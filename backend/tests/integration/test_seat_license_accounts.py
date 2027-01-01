"""Everywhere a person's account becomes active asks for a seat, and nowhere else does."""

import asyncio
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
import pytest
from click.testing import CliRunner
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.commands import provision_owner as provision
from app.core.config import settings
from app.core.exceptions import PaymentRequiredError
from app.core.permissions import AuthContext, OrgRoleName
from app.db.models.agent import Agent
from app.db.models.audit_log import AppAdminAuditLog
from app.db.models.deployment_settings import DeploymentSettings
from app.db.models.organization import Invitation, Organization
from app.db.models.session import Session
from app.db.models.user import User
from app.repositories import user_repo
from app.schemas.deployment_settings import DeploymentSettingsUpdate
from app.schemas.user import UserCreate, UserUpdate
from app.services import seat_license
from app.services.deployment_settings import DeploymentSettingsService
from app.services.invitation import InvitationService
from app.services.seat_license import SeatLicenseService
from app.services.user import UserService
from tests.billing_service import LICENSE_KEY, BillingService

pytestmark = pytest.mark.anyio

OWNER = "duena@example.com"


@pytest.fixture
def billing(monkeypatch: pytest.MonkeyPatch) -> BillingService:
    service = BillingService()
    service.install(monkeypatch)
    return service


def _account(email: str) -> UserCreate:
    return UserCreate(email=email, password="Secret-pass-1")


async def _emails(db: AsyncSession) -> set[str]:
    return set(await db.scalars(select(User.email)))


@pytest.fixture
async def owner(db: AsyncSession, billing: BillingService) -> User:
    user = await UserService(db).register(_account(OWNER))
    await db.commit()
    return user


async def test_the_first_account_needs_no_seat_and_no_billing_service(
    db: AsyncSession, billing: BillingService
) -> None:
    billing.down = lambda: httpx.Response(503)
    user = await UserService(db).register(_account(OWNER))
    assert user.is_app_admin
    assert billing.requests == []


@pytest.mark.security
@pytest.mark.parametrize("oauth", [False, True])
async def test_signing_up_past_the_limit_creates_nobody(
    db: AsyncSession, billing: BillingService, owner: User, oauth: bool
) -> None:
    service = UserService(db)
    with pytest.raises(PaymentRequiredError) as refused:
        if oauth:
            await service.get_or_create_oauth_account(
                provider="ldap", provider_id="uid-2", email="beto@example.com"
            )
        else:
            await service.register(_account("beto@example.com"))
    assert refused.value.details is not None
    assert (refused.value.details["seats"], refused.value.details["seats_used"]) == (1, 1)
    assert await _emails(db) == {OWNER}


@pytest.mark.parametrize("oauth", [False, True])
async def test_a_seat_bought_since_the_last_heartbeat_lets_the_person_in(
    db: AsyncSession, billing: BillingService, owner: User, oauth: bool
) -> None:
    await SeatLicenseService(db).heartbeat()
    billing.seats = 2
    service = UserService(db)
    if oauth:
        await service.get_or_create_oauth_account(
            provider="google", provider_id="g-2", email="beto@example.com"
        )
    else:
        await service.register(_account("beto@example.com"))
    assert await _emails(db) == {OWNER, "beto@example.com"}


async def test_somebody_who_already_has_an_account_signs_in_whatever_the_licence_says(
    db: AsyncSession, billing: BillingService, owner: User
) -> None:
    await UserService(db).prove_address(owner, email=OWNER, method="operator")
    billing.status = "canceled"
    account = await UserService(db).get_or_create_oauth_account(
        provider="google", provider_id="g-1", email=OWNER
    )
    assert account.user.id == owner.id
    assert billing.requests == []


@pytest.mark.security
async def test_two_people_cannot_both_take_the_last_seat(
    db: AsyncSession, engine: AsyncEngine, billing: BillingService, owner: User
) -> None:
    billing.seats = 2
    await SeatLicenseService(db).heartbeat()
    factory = async_sessionmaker(engine, expire_on_commit=False)

    async def sign_up(email: str) -> None:
        async with factory() as session:
            await UserService(session).register(_account(email))
            await asyncio.sleep(0.1)
            await session.commit()

    async with asyncio.timeout(20):
        outcomes = await asyncio.gather(
            sign_up("beto@example.com"), sign_up("caro@example.com"), return_exceptions=True
        )
    assert sorted(type(outcome).__name__ for outcome in outcomes) == [
        "NoneType",
        "PaymentRequiredError",
    ]
    assert await user_repo.count_active(db) == 2


@pytest.mark.security
async def test_a_suspended_person_needs_a_seat_to_come_back_but_not_to_leave(
    db: AsyncSession, billing: BillingService, owner: User
) -> None:
    billing.seats = 2
    users = UserService(db)
    beto = await users.register(_account("beto@example.com"))
    owner_id, beto_id = owner.id, beto.id
    await users.admin_update(beto_id, UserUpdate(is_active=False), acting_admin_id=owner_id)
    await users.register(_account("caro@example.com"))
    await db.commit()

    with pytest.raises(PaymentRequiredError):
        await users.admin_update(beto_id, UserUpdate(is_active=True), acting_admin_id=owner_id)
    with pytest.raises(PaymentRequiredError):
        await users.update(beto_id, UserUpdate(is_active=True))
    await db.rollback()
    assert await user_repo.count_active(db) == 2

    billing.seats = 3
    seat_license._refreshed_at = None
    back = await users.admin_update(beto_id, UserUpdate(is_active=True), acting_admin_id=owner_id)
    assert back.is_active


async def test_editing_an_active_person_at_the_limit_is_not_adding_one(
    db: AsyncSession, billing: BillingService, owner: User
) -> None:
    changed = await UserService(db).admin_update(
        owner.id, UserUpdate(full_name="Ana", is_active=True), acting_admin_id=owner.id
    )
    assert changed.full_name == "Ana"
    assert billing.requests == []


async def _as_owner(db: AsyncSession, owner: User) -> AuthContext:
    organization_id = await db.scalar(
        select(Organization.id).where(Organization.created_by_user_id == owner.id)
    )
    assert organization_id is not None
    return AuthContext(user_id=owner.id, organization_id=organization_id, role=OrgRoleName.OWNER)


@pytest.mark.security
async def test_the_inviter_hears_that_no_seat_is_free(
    db: AsyncSession, billing: BillingService, owner: User
) -> None:
    ctx = await _as_owner(db, owner)
    with pytest.raises(PaymentRequiredError):
        await InvitationService(db).invite(ctx.organization_id, "beto@example.com", "member", ctx)
    assert await db.scalar(select(func.count()).select_from(Invitation)) == 0


async def test_inviting_an_existing_account_or_making_a_link_needs_no_seat(
    db: AsyncSession, billing: BillingService, owner: User
) -> None:
    ctx = await _as_owner(db, owner)
    db.add(User(email="beto@example.com", hashed_password="x"))
    await db.flush()
    await InvitationService(db).invite(ctx.organization_id, "beto@example.com", "member", ctx)
    await InvitationService(db).create_link(ctx.organization_id, "member", ctx)
    assert await db.scalar(select(func.count()).select_from(Invitation)) == 2
    assert billing.requests == []


async def test_without_a_licence_nobody_is_counted(
    db: AsyncSession, owner: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "INERWORK_LICENSE_KEY", None)
    counted = AsyncMock()
    monkeypatch.setattr(user_repo, "count_active", counted)
    ctx = await _as_owner(db, owner)
    users = UserService(db)
    beto = await users.register(_account("beto@example.com"))
    await users.update(beto.id, UserUpdate(is_active=False))
    await users.admin_update(beto.id, UserUpdate(is_active=True), acting_admin_id=owner.id)
    await InvitationService(db).invite(ctx.organization_id, "caro@example.com", "member", ctx)
    counted.assert_not_awaited()


class TestProvisionOwner:
    @pytest.fixture(autouse=True)
    def _managed(
        self, engine: AsyncEngine, billing: BillingService, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """The command opens its own sessions, on the database `engine` emptied."""
        monkeypatch.setattr(settings, "INERWORK_MANAGED", True)
        client = MagicMock(connect=AsyncMock(), close=AsyncMock())
        client.get = AsyncMock(return_value=None)
        client.set = AsyncMock(return_value=True)
        monkeypatch.setattr(seat_license, "RedisClient", lambda: client)

    @staticmethod
    async def _run(email: str = OWNER, org: str = "Taller Ruiz") -> str:
        arguments = ["--email", email, "--name", "Ana Ruiz", "--org", org]
        result = await asyncio.to_thread(CliRunner().invoke, provision.provision_owner, arguments)
        assert LICENSE_KEY not in result.output
        assert result.exception is None or isinstance(result.exception, SystemExit)
        return f"{result.exit_code} {result.output}"

    async def test_an_empty_installation_gets_its_owner_and_nothing_to_run(
        self, db: AsyncSession, billing: BillingService
    ) -> None:
        said = await self._run()

        assert said.startswith("0 ")
        owner = (await db.execute(select(User))).scalar_one()
        assert (owner.email, owner.full_name, owner.is_app_admin) == (OWNER, "Ana Ruiz", True)
        assert owner.email_verified_at is not None
        organization = (await db.execute(select(Organization))).scalar_one()
        assert (organization.name, organization.is_personal) == ("Taller Ruiz", False)
        row = (await db.execute(select(DeploymentSettings))).scalar_one()
        assert row.signup_mode == "invite_only"
        # Only the draft every sign-up is given: nothing that can run.
        agents = list(await db.scalars(select(Agent).where(Agent.kind == "agent")))
        assert [(agent.slug, agent.current_version_id) for agent in agents] == [("agenticos", None)]
        assert [report["seats_used"] for report in billing.reports] == [1]

    async def test_running_it_again_changes_nothing_and_reports_again(
        self, db: AsyncSession, billing: BillingService
    ) -> None:
        await self._run()
        owner = (await db.execute(select(User))).scalar_one()
        await DeploymentSettingsService(db).update(
            actor_user_id=owner.id, data=DeploymentSettingsUpdate(signup_mode="open")
        )
        await db.commit()

        assert (await self._run(org="Otro nombre")).startswith("0 ")

        await db.rollback()
        assert await _emails(db) == {OWNER}
        assert list(await db.scalars(select(Organization.name))) == ["Taller Ruiz"]
        assert await db.scalar(select(DeploymentSettings.signup_mode)) == "open"
        assert len(billing.requests) == 2

    @pytest.mark.security
    async def test_an_installation_that_has_an_owner_is_not_given_another(
        self, db: AsyncSession, billing: BillingService
    ) -> None:
        await self._run()
        said = await self._run(email="otra@example.com")
        assert said.startswith("1 ") and "already belongs to another account" in said
        assert await _emails(db) == {OWNER}

    @pytest.mark.security
    async def test_somebody_signing_up_at_the_same_moment_keeps_the_installation(
        self, db: AsyncSession, billing: BillingService, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        billing.seats = 5
        db.add(User(email="otra@example.com", hashed_password="x", is_app_admin=True))
        await db.commit()
        monkeypatch.setattr(UserService, "has_any", AsyncMock(return_value=False))
        said = await self._run()
        assert said.startswith("1 ")

    async def test_an_address_that_is_not_one_is_refused_without_the_password(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(provision.secrets, "token_urlsafe", lambda _n: "generated-password")
        said = await self._run(email="no es un correo")
        assert said.startswith("2 ") and "email" in said
        assert "generated-password" not in said

    async def test_it_also_sets_up_an_installation_without_a_licence(
        self, db: AsyncSession, billing: BillingService, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(settings, "INERWORK_LICENSE_KEY", None)
        assert "No licence configured" in await self._run()
        assert billing.requests == []

    async def test_an_unreachable_licence_service_leaves_the_owner_in_place(
        self, db: AsyncSession, billing: BillingService
    ) -> None:
        billing.down = lambda: httpx.Response(503)
        said = await self._run()
        assert said.startswith("0 ") and "did not confirm" in said
        assert await _emails(db) == {OWNER}

    async def test_the_owners_link_works_once_and_is_reported_until_it_did(
        self, db: AsyncSession, billing: BillingService
    ) -> None:
        await self._run()
        service = SeatLicenseService(db)
        await service.heartbeat()
        first, second = (str(report["owner_setup_url"]) for report in billing.reports)
        assert first != second
        assert second.startswith(f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?")
        token = parse_qs(urlsplit(second).query)["token"][0]
        claims = jwt.decode(token, options={"verify_signature": False})
        left = datetime.fromtimestamp(claims["exp"], UTC) - datetime.now(UTC)
        assert timedelta(hours=47) < left <= timedelta(hours=48)

        await UserService(db).confirm_password_reset(token, "Mi-clave-nueva-1")
        await service.heartbeat()

        assert billing.reports[-1]["owner_setup_url"] is None
        trail = [f"{entry.details}" for entry in await db.scalars(select(AppAdminAuditLog))]
        assert not [details for details in trail if LICENSE_KEY in details or token in details]

    @pytest.mark.security
    @pytest.mark.parametrize("why", ["self_hosted", "signed_in", "suspended", "nobody"])
    async def test_no_link_is_made_for_anybody_else(
        self,
        db: AsyncSession,
        billing: BillingService,
        monkeypatch: pytest.MonkeyPatch,
        why: str,
    ) -> None:
        if why != "nobody":
            await self._run()
            owner = (await db.execute(select(User))).scalar_one()
        if why == "self_hosted":
            monkeypatch.setattr(settings, "INERWORK_MANAGED", False)
        elif why == "signed_in":
            db.add(
                Session(
                    user_id=owner.id,
                    refresh_token_hash="h",
                    is_active=False,
                    expires_at=datetime.now(UTC),
                )
            )
        elif why == "suspended":
            owner.is_active = False
        await db.flush()
        await SeatLicenseService(db).heartbeat()
        assert billing.reports[-1]["owner_setup_url"] is None
