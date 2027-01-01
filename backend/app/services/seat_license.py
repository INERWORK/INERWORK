"""The optional licence that says how many people an installation may have.

The installation calls the billing service and never the other way round. Each
heartbeat reports how many accounts are active and gets back a token signed with
Ed25519, which is kept in Redis and verified again every time it is read: a
billing service nobody can reach changes nothing until that token expires.

The licence only decides whether one more person may be added. It never signs
anybody out, and without `INERWORK_LICENSE_KEY` nothing here runs a query.
`docs/inerwork/licencia.md` is the operator's page.
"""

import asyncio
import base64
import logging
import time
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Literal

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app import __version__
from app.clients.redis import RedisClient
from app.core.config import settings
from app.core.exceptions import PaymentRequiredError
from app.core.security import create_password_reset_token
from app.db.locks import LockScope, hold_name
from app.repositories import session_repo, user_repo
from app.schemas.seat_license import (
    Heartbeat,
    HeartbeatAnswer,
    LicenseClaims,
    SeatLicenseRead,
    StoredLicense,
)
from app.services import redis_view

logger = logging.getLogger(__name__)

ISSUER = "inerwork-cloud"
HEARTBEAT_TIMEOUT_SECONDS = 5.0
REFRESH_EVERY_SECONDS = 20
"""How often reaching the limit may ask the billing service again."""

OWNER_SETUP_LINK_LASTS = timedelta(hours=48)
_CLOCK_SKEW_SECONDS = 60

_TOKEN_KEY = "seat-license:token"
_REFRESH_KEY = "seat-license:refresh"

type Refusal = Literal["no_license", "expired", "suspended", "canceled", "seat_limit"]

_redis: RedisClient | None = None
# What this process last heard, for as long as Redis cannot say.
_remembered: StoredLicense | None = None
_refreshed_at: float | None = None


def configure(redis: RedisClient | None) -> None:
    """Hand over the shared Redis client, or withdraw it with `None`."""
    global _redis
    _redis = redis


@asynccontextmanager
async def own_redis() -> AsyncGenerator[None]:
    """A client for a process that ran none of the API's startup: the worker, a command."""
    client = RedisClient()
    await client.connect()
    configure(client)
    try:
        yield
    finally:
        configure(None)
        await client.close()


def verify(token: str, *, allow_expired: bool = False) -> LicenseClaims:
    """The claims of a token this installation's billing service signed for it.

    Raises:
        jwt.InvalidTokenError: Another algorithm, key, issuer or installation, or expired.
        ValidationError: Signed, but not a licence this version understands.
    """
    raw = base64.urlsafe_b64decode(settings.INERWORK_LICENSE_PUBLIC_KEY + "=")
    payload = jwt.decode(
        token,
        Ed25519PublicKey.from_public_bytes(raw),
        algorithms=["EdDSA"],
        issuer=ISSUER,
        audience=str(settings.INERWORK_INSTALLATION_ID),
        leeway=_CLOCK_SKEW_SECONDS,
        options={
            "require": ["iss", "sub", "aud", "iat", "exp"],
            "verify_exp": not allow_expired,
        },
    )
    return LicenseClaims.model_validate(payload)


async def _stored() -> StoredLicense | None:
    if _redis is None:
        return _remembered
    try:
        async with asyncio.timeout(redis_view.TIMEOUT_SECONDS):
            value = await _redis.get(_TOKEN_KEY)
    except Exception as error:
        redis_view.failed(logger, "seat_license_read_failed", error)
        return _remembered
    return StoredLicense.model_validate_json(value) if value else _remembered


async def _store(stored: StoredLicense) -> None:
    global _remembered
    _remembered = stored
    if _redis is None:
        return
    try:
        async with asyncio.timeout(redis_view.TIMEOUT_SECONDS):
            await _redis.set(_TOKEN_KEY, stored.model_dump_json())
    except Exception as error:
        redis_view.failed(logger, "seat_license_store_failed", error)


async def _may_refresh() -> bool:
    """Claim the next on-demand heartbeat, across processes while Redis answers."""
    global _refreshed_at
    if _redis is not None:
        try:
            async with asyncio.timeout(redis_view.TIMEOUT_SECONDS):
                return await _redis.set(_REFRESH_KEY, "1", ttl=REFRESH_EVERY_SECONDS, nx=True)
        except Exception as error:
            redis_view.failed(logger, "seat_license_refresh_claim_failed", error)
    now = time.monotonic()
    if _refreshed_at is not None and now - _refreshed_at < REFRESH_EVERY_SECONDS:
        return False
    _refreshed_at = now
    return True


async def _current() -> tuple[LicenseClaims, datetime] | None:
    """The last confirmed licence, expired or not, and when it was confirmed."""
    try:
        stored = await _stored()
        if stored is None:
            return None
        return verify(stored.token, allow_expired=True), stored.checked_at
    except (jwt.InvalidTokenError, ValidationError) as error:
        # The public key, the installation or the format changed since it was stored.
        logger.warning("seat_license_stored_token_rejected", extra={"failure": _kind(error)})
        return None


def _kind(error: Exception) -> str:
    """What failed, in words that never repeat what was sent or received."""
    if isinstance(error, httpx.HTTPStatusError):
        return f"http_{error.response.status_code}"
    return type(error).__name__


def _expired(claims: LicenseClaims) -> bool:
    return claims.exp <= datetime.now(UTC)


def _refusal(claims: LicenseClaims | None, seats_used: int) -> Refusal | None:
    if claims is None:
        return "no_license"
    if _expired(claims):
        return "expired"
    if claims.status == "suspended" or claims.status == "canceled":
        return claims.status
    return "seat_limit" if seats_used >= claims.seats else None


def _message(reason: Refusal, claims: LicenseClaims | None, seats_used: int) -> str:
    if claims is None:
        return (
            "This installation's licence has not been confirmed yet, so no people can be "
            "added. Check its connection to the licence service."
        )
    seats = "1 seat" if claims.seats == 1 else f"{claims.seats} seats"
    if reason == "seat_limit":
        return (
            f"This installation has {seats} and {seats_used} in use. "
            f"Add seats at {claims.manage_url}"
        )
    return (
        f"This installation's licence ({seats}) is {reason}, so no people can be added. "
        f"Manage it at {claims.manage_url}"
    )


class SeatLicenseService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def require_seat(self) -> None:
        """Refuse to activate one more account unless a seat is free, and hold that answer.

        Call it right before the account becomes active. Whoever asks next waits
        for this transaction to end, so two requests cannot both take the last
        seat. The first check is outside the lock, so the billing service is
        normally asked before anybody is made to wait for it.

        Raises:
            PaymentRequiredError: No seat is free, or the licence admits nobody.
        """
        if settings.INERWORK_LICENSE_KEY is None:
            return
        await self.require_free_seat()
        await hold_name(self.db, LockScope.LICENSED_SEATS, "deployment")
        await self.require_free_seat()

    async def require_free_seat(self) -> None:
        """The same refusal without holding the seat, for a step that adds nobody yet."""
        if settings.INERWORK_LICENSE_KEY is None:
            return
        seats_used = await user_repo.count_active(self.db)
        if await self._refused(seats_used) is None:
            return
        if await _may_refresh():
            await self.heartbeat()
        # Read again even when another request asked: its answer may be in by now.
        refused = await self._refused(seats_used)
        if refused is None:
            return
        reason, claims = refused
        raise PaymentRequiredError(
            message=_message(reason, claims, seats_used),
            details={
                "reason": reason,
                "seats": claims.seats if claims else None,
                "seats_used": seats_used,
                "manage_url": claims.manage_url if claims else None,
            },
        )

    async def _refused(self, seats_used: int) -> tuple[Refusal, LicenseClaims | None] | None:
        current = await _current()
        claims = current[0] if current else None
        reason = _refusal(claims, seats_used)
        return None if reason is None else (reason, claims)

    async def read(self) -> SeatLicenseRead:
        """What the deployment's administrator is shown. Never asks the billing service."""
        if settings.INERWORK_LICENSE_KEY is None:
            return SeatLicenseRead(configured=False)
        seats_used = await user_repo.count_active(self.db)
        current = await _current()
        if current is None:
            return SeatLicenseRead(configured=True, seats_used=seats_used)
        claims, checked_at = current
        return SeatLicenseRead(
            configured=True,
            plan=claims.plan,
            status="expired" if _expired(claims) else claims.status,
            seats=claims.seats,
            seats_used=seats_used,
            manage_url=claims.manage_url,
            last_checked_at=checked_at,
            expires_at=claims.exp,
        )

    async def heartbeat(self) -> bool:
        """Report the seats in use and keep the token that comes back.

        Returns:
            Whether a valid token arrived. Anything else - a refusal, an outage,
            a token that does not verify - leaves the last one in place.
        """
        key = settings.INERWORK_LICENSE_KEY
        installation_id = settings.INERWORK_INSTALLATION_ID
        if key is None or installation_id is None:
            return False
        body = Heartbeat(
            installation_id=installation_id,
            version=__version__,
            seats_used=await user_repo.count_active(self.db),
            owner_setup_url=await self._owner_setup_url(),
        )
        try:
            async with (
                asyncio.timeout(HEARTBEAT_TIMEOUT_SECONDS),
                httpx.AsyncClient(timeout=HEARTBEAT_TIMEOUT_SECONDS) as client,
            ):
                response = await client.post(
                    f"{settings.INERWORK_LICENSE_URL.rstrip('/')}/v1/licencias/latido",
                    json=body.model_dump(mode="json"),
                    headers={"Authorization": f"Bearer {key.get_secret_value()}"},
                )
            response.raise_for_status()
            token = HeartbeatAnswer.model_validate_json(response.content).token
            verify(token)
        except (httpx.HTTPError, TimeoutError, ValidationError, jwt.InvalidTokenError) as error:
            logger.warning("seat_license_heartbeat_failed", extra={"failure": _kind(error)})
            return False
        await _store(StoredLicense(token=token, checked_at=datetime.now(UTC)))
        return True

    async def _owner_setup_url(self) -> str | None:
        """Where a managed installation's owner chooses a first password, until they have.

        Nobody knows the password the account was created with, so a new link is
        made for every heartbeat. Setting a password moves `credential_version`,
        which ends every link made before it.
        """
        if not settings.INERWORK_MANAGED:
            return None
        owner = await user_repo.first_app_admin(self.db)
        if owner is None or not owner.is_active or owner.credential_version != 0:
            return None
        if await session_repo.get_user_sessions(self.db, owner.id, open_only=False, limit=1):
            return None
        # `UserService` asks this module for a seat.
        from app.services.user import UserService

        token = create_password_reset_token(
            str(owner.id),
            OWNER_SETUP_LINK_LASTS,
            credential_version=owner.credential_version,
        )
        return UserService.password_reset_url(token)
