"""The optional seat licence: what it accepts as proof, and what it does without it.

The places that ask for a seat are tested against a real database in
`tests/integration/test_seat_license_accounts.py`.
"""

import logging
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from pydantic import SecretStr, ValidationError

from app.core.config import Settings, settings
from app.core.exceptions import PaymentRequiredError
from app.repositories import user_repo
from app.services import redis_view, seat_license
from app.services.seat_license import SeatLicenseService
from app.worker.jobs import Tick
from app.worker.tasks import seat_license_tasks
from tests.billing_service import INSTALLATION, LICENSE_KEY, MANAGE_URL, BillingService, public_key

pytestmark = pytest.mark.anyio


class MemoryRedis:
    """What the licence uses of Redis; `broken` is a server that stopped answering."""

    def __init__(self) -> None:
        self.values: dict[str, str] = {}
        self.broken = False

    async def get(self, key: str) -> str | None:
        if self.broken:
            raise ConnectionError("redis is away")
        return self.values.get(key)

    async def set(self, key: str, value: str, ttl: int | None = None, nx: bool = False) -> bool:
        if self.broken:
            raise ConnectionError("redis is away")
        if nx and key in self.values:
            return False
        self.values[key] = value
        return True


@pytest.fixture
def billing(monkeypatch: pytest.MonkeyPatch) -> BillingService:
    service = BillingService()
    service.install(monkeypatch)
    monkeypatch.setattr(redis_view, "_logged_at", {})
    return service


@pytest.fixture
def active(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    """How many accounts are active."""
    count = AsyncMock(return_value=1)
    monkeypatch.setattr(user_repo, "count_active", count)
    return count


@pytest.fixture
def redis(billing: BillingService, monkeypatch: pytest.MonkeyPatch) -> MemoryRedis:
    memory = MemoryRedis()
    monkeypatch.setattr(seat_license, "_redis", memory)
    return memory


async def _refusal(service: SeatLicenseService) -> PaymentRequiredError:
    with pytest.raises(PaymentRequiredError) as refused:
        await service.require_free_seat()
    return refused.value


class TestSettings:
    @staticmethod
    def _configured(**changes: object) -> dict[str, object]:
        return {
            "INERWORK_LICENSE_KEY": LICENSE_KEY,
            "INERWORK_LICENSE_URL": "https://cobro.example",
            "INERWORK_LICENSE_PUBLIC_KEY": public_key(Ed25519PrivateKey.generate()),
            "INERWORK_INSTALLATION_ID": str(INSTALLATION),
            **changes,
        }

    def test_no_licence_is_the_default(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INERWORK_LICENSE_KEY", raising=False)
        defaults = Settings(_env_file=None)
        assert defaults.INERWORK_LICENSE_KEY is None
        assert defaults.INERWORK_MANAGED is False

    @pytest.mark.parametrize("url", ["https://cobro.example/v2", "http://127.0.0.1:8080"])
    def test_a_complete_licence_is_accepted(self, url: str) -> None:
        loaded = Settings(_env_file=None, **self._configured(INERWORK_LICENSE_URL=url))
        assert loaded.INERWORK_INSTALLATION_ID == INSTALLATION
        assert LICENSE_KEY not in repr(loaded)

    @pytest.mark.parametrize(
        ("changes", "named"),
        [
            ({"INERWORK_LICENSE_KEY": "inw_lic_short"}, "INERWORK_LICENSE_KEY must be"),
            ({"INERWORK_LICENSE_URL": ""}, "also needs INERWORK_LICENSE_URL"),
            ({"INERWORK_LICENSE_PUBLIC_KEY": ""}, "also needs INERWORK_LICENSE_PUBLIC_KEY"),
            ({"INERWORK_INSTALLATION_ID": None}, "also needs INERWORK_INSTALLATION_ID"),
            ({"INERWORK_LICENSE_URL": "http://cobro.example"}, "must use https"),
            ({"INERWORK_LICENSE_URL": "https://u:p@cobro.example"}, "must not carry credentials"),
            ({"INERWORK_LICENSE_PUBLIC_KEY": "no es base64"}, "raw Ed25519 public key"),
            ({"INERWORK_LICENSE_PUBLIC_KEY": "AAAA"}, "raw Ed25519 public key"),
        ],
    )
    def test_an_incomplete_licence_stops_the_start_without_repeating_the_key(
        self, changes: dict[str, object], named: str
    ) -> None:
        with pytest.raises(ValidationError) as refused:
            Settings(_env_file=None, **self._configured(**changes))
        assert named in str(refused.value)
        assert "inw_lic_k" not in str(refused.value)
        assert "inw_lic_short" not in str(refused.value)


@pytest.mark.security
class TestTokens:
    def test_a_token_signed_for_this_installation_is_read(self, billing: BillingService) -> None:
        claims = seat_license.verify(billing.token(seats=7))
        assert (claims.seats, claims.status, claims.manage_url) == (7, "active", MANAGE_URL)

    def test_a_token_signed_by_another_key_is_refused(self, billing: BillingService) -> None:
        stranger = BillingService()
        with pytest.raises(jwt.InvalidSignatureError):
            seat_license.verify(stranger.token())

    def test_another_algorithm_is_refused(self, billing: BillingService) -> None:
        claims = jwt.decode(billing.token(), options={"verify_signature": False})
        forged = jwt.encode(claims, "a-secret-long-enough-for-hs256-to-accept", algorithm="HS256")
        with pytest.raises(jwt.InvalidAlgorithmError):
            seat_license.verify(forged)
        with pytest.raises(jwt.InvalidTokenError):
            seat_license.verify(jwt.encode(claims, "", algorithm="none"))

    @pytest.mark.parametrize(
        ("changes", "failure"),
        [
            ({"aud": str(uuid4())}, jwt.InvalidAudienceError),
            ({"iss": "somebody-else"}, jwt.InvalidIssuerError),
            ({"exp": datetime.now(UTC) - timedelta(hours=1)}, jwt.ExpiredSignatureError),
            ({"seats": 0}, ValidationError),
            ({"status": "trial"}, ValidationError),
        ],
    )
    def test_a_signed_token_for_something_else_is_refused(
        self, billing: BillingService, changes: dict[str, object], failure: type[Exception]
    ) -> None:
        with pytest.raises(failure):
            seat_license.verify(billing.token(**changes))

    def test_a_clock_a_few_seconds_behind_does_not_refuse_a_new_token(
        self, billing: BillingService
    ) -> None:
        ahead = datetime.now(UTC) + timedelta(seconds=30)
        assert seat_license.verify(billing.token(iat=ahead)).seats == 1


class TestHeartbeat:
    async def test_it_reports_the_contract_and_nothing_else(
        self, billing: BillingService, active: AsyncMock
    ) -> None:
        active.return_value = 3
        assert await SeatLicenseService(AsyncMock()).heartbeat()

        (request,) = billing.requests
        assert str(request.url) == "https://cobro.example/base/v1/licencias/latido"
        assert request.headers["authorization"] == f"Bearer {LICENSE_KEY}"
        assert billing.reports == [
            {
                "installation_id": str(INSTALLATION),
                "version": seat_license.__version__,
                "seats_used": 3,
                "owner_setup_url": None,
            }
        ]

    @pytest.mark.parametrize(
        ("status", "body"),
        [(401, {}), (409, {}), (500, {}), (302, {}), (200, {}), (200, {"token": "not.a.token"})],
    )
    async def test_a_refusal_or_an_unusable_answer_keeps_the_last_licence(
        self, billing: BillingService, active: AsyncMock, status: int, body: dict[str, str]
    ) -> None:
        service = SeatLicenseService(AsyncMock())
        billing.seats = 5
        await service.heartbeat()
        billing.down = lambda: httpx.Response(status, json=body)

        assert not await service.heartbeat()
        assert (await service.read()).seats == 5
        await service.require_free_seat()

    async def test_an_outage_is_logged_without_the_key(
        self, billing: BillingService, active: AsyncMock, caplog: pytest.LogCaptureFixture
    ) -> None:
        def unreachable() -> httpx.Response:
            raise httpx.ConnectTimeout(f"timed out sending {LICENSE_KEY}")

        billing.down = unreachable
        with caplog.at_level(logging.DEBUG):
            assert not await SeatLicenseService(AsyncMock()).heartbeat()
        assert [r.failure for r in caplog.records if hasattr(r, "failure")] == ["ConnectTimeout"]
        assert not [r for r in caplog.records if LICENSE_KEY in f"{r.__dict__}"]

    async def test_without_a_licence_nothing_is_sent(
        self, billing: BillingService, active: AsyncMock, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(settings, "INERWORK_LICENSE_KEY", None)
        db = AsyncMock()
        service = SeatLicenseService(db)
        assert not await service.heartbeat()
        await service.require_seat()
        await service.require_free_seat()
        assert (await service.read()).model_dump(exclude_defaults=True) == {"configured": False}
        assert billing.requests == []
        active.assert_not_awaited()
        assert db.mock_calls == []


@pytest.mark.security
class TestRefusals:
    async def test_the_last_seat_taken_says_how_many_and_where_to_add_more(
        self, billing: BillingService, active: AsyncMock
    ) -> None:
        billing.seats, active.return_value = 2, 2
        refused = await _refusal(SeatLicenseService(AsyncMock()))
        assert refused.status_code == 402
        assert refused.details == {
            "reason": "seat_limit",
            "seats": 2,
            "seats_used": 2,
            "manage_url": MANAGE_URL,
        }
        assert "2 seats" in refused.message and MANAGE_URL in refused.message

    async def test_a_seat_just_bought_counts_at_once(
        self, billing: BillingService, active: AsyncMock
    ) -> None:
        service = SeatLicenseService(AsyncMock())
        await service.heartbeat()
        billing.seats = 2
        await service.require_free_seat()
        assert len(billing.requests) == 2

    async def test_a_free_seat_is_given_without_asking_the_billing_service(
        self, billing: BillingService, active: AsyncMock
    ) -> None:
        service = SeatLicenseService(AsyncMock())
        billing.seats = 2
        await service.heartbeat()
        await service.require_free_seat()
        assert len(billing.requests) == 1

    @pytest.mark.parametrize("shared", [True, False])
    async def test_the_limit_asks_again_only_every_twenty_seconds(
        self,
        billing: BillingService,
        active: AsyncMock,
        redis: MemoryRedis,
        monkeypatch: pytest.MonkeyPatch,
        shared: bool,
    ) -> None:
        if not shared:
            monkeypatch.setattr(seat_license, "_redis", None)
        service = SeatLicenseService(AsyncMock())
        for _ in range(3):
            await _refusal(service)
        assert len(billing.requests) == 1

        redis.values.pop("seat-license:refresh", None)
        monkeypatch.setattr(seat_license, "_refreshed_at", -1000.0)
        await _refusal(service)
        assert len(billing.requests) == 2

    @pytest.mark.parametrize("status", ["suspended", "canceled"])
    async def test_a_stopped_licence_adds_nobody_however_many_seats_it_has(
        self, billing: BillingService, active: AsyncMock, status: str
    ) -> None:
        billing.seats, billing.status = 50, status
        refused = await _refusal(SeatLicenseService(AsyncMock()))
        assert refused.details is not None
        assert refused.details["reason"] == status
        assert status in refused.message

    async def test_a_late_payment_still_adds_people(
        self, billing: BillingService, active: AsyncMock
    ) -> None:
        billing.seats, billing.status = 2, "past_due"
        await SeatLicenseService(AsyncMock()).require_free_seat()

    async def test_an_installation_never_confirmed_adds_nobody(
        self, billing: BillingService, active: AsyncMock
    ) -> None:
        billing.down = lambda: httpx.Response(503)
        service = SeatLicenseService(AsyncMock())
        refused = await _refusal(service)
        assert refused.details == {
            "reason": "no_license",
            "seats": None,
            "seats_used": 1,
            "manage_url": None,
        }
        read = await service.read()
        assert (read.configured, read.status, read.seats_used) == (True, None, 1)

    async def test_an_expired_licence_adds_nobody_and_still_says_where_to_renew(
        self, billing: BillingService, active: AsyncMock, redis: MemoryRedis
    ) -> None:
        billing.seats = 9
        past = datetime.now(UTC) - timedelta(days=1)
        stored = seat_license.StoredLicense(token=billing.token(exp=past), checked_at=past)
        redis.values["seat-license:token"] = stored.model_dump_json()
        billing.down = lambda: httpx.Response(503)

        service = SeatLicenseService(AsyncMock())
        refused = await _refusal(service)
        assert refused.details is not None
        assert refused.details["reason"] == "expired"
        assert MANAGE_URL in refused.message
        assert (await service.read()).status == "expired"


class TestRedis:
    async def test_what_one_process_confirms_every_other_reads(
        self,
        billing: BillingService,
        active: AsyncMock,
        redis: MemoryRedis,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        billing.seats = 4
        await SeatLicenseService(AsyncMock()).heartbeat()
        monkeypatch.setattr(seat_license, "_remembered", None)

        read = await SeatLicenseService(AsyncMock()).read()
        assert (read.plan, read.status, read.seats) == ("self_hosted", "active", 4)
        assert read.last_checked_at is not None and read.expires_at is not None
        assert LICENSE_KEY not in "".join(redis.values.values())

    async def test_an_outage_neither_raises_nor_forgets_the_licence(
        self, billing: BillingService, active: AsyncMock, redis: MemoryRedis
    ) -> None:
        redis.broken = True
        service = SeatLicenseService(AsyncMock())
        billing.seats = 2
        await service.require_free_seat()
        await service.require_free_seat()
        assert len(billing.requests) == 1

    @pytest.mark.parametrize(
        "value", ["{}", '{"token": "x.y.z", "checked_at": "2027-01-01T00:00Z"}']
    )
    async def test_a_stored_value_that_does_not_verify_is_no_licence(
        self, billing: BillingService, active: AsyncMock, redis: MemoryRedis, value: str
    ) -> None:
        redis.values["seat-license:token"] = value
        assert (await SeatLicenseService(AsyncMock()).read()).status is None


class TestSchedule:
    async def test_the_heartbeat_does_nothing_without_a_licence(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(settings, "INERWORK_LICENSE_KEY", None)
        opened = MagicMock()
        monkeypatch.setattr(seat_license_tasks, "get_worker_db_context", opened)
        assert await seat_license_tasks.seat_license_heartbeat() == "disabled"
        opened.assert_not_called()

    @pytest.mark.parametrize(("status", "said"), [(200, "confirmed"), (503, "kept_last")])
    async def test_each_tick_confirms_the_licence_on_a_client_of_its_own(
        self,
        billing: BillingService,
        active: AsyncMock,
        monkeypatch: pytest.MonkeyPatch,
        status: int,
        said: str,
    ) -> None:
        from app.worker.handlers import production
        from app.worker.jobs import SEAT_LICENSE_HEARTBEAT

        client = MagicMock(connect=AsyncMock(), close=AsyncMock(), set=AsyncMock())
        monkeypatch.setattr(seat_license, "RedisClient", lambda: client)
        monkeypatch.setattr(seat_license_tasks, "get_worker_db_context", MagicMock())
        if status != 200:
            billing.down = lambda: httpx.Response(status)

        handler = production()[SEAT_LICENSE_HEARTBEAT.kind]
        assert await handler.run(Tick(scheduled_for=datetime.now(UTC))) == said
        client.close.assert_awaited_once()
        assert seat_license._redis is None


@pytest.mark.security
def test_the_key_is_a_secret_wherever_settings_are_shown(
    billing: BillingService, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert isinstance(settings.INERWORK_LICENSE_KEY, SecretStr)
    assert LICENSE_KEY not in str(settings.model_dump())
