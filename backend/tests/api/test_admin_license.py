"""The seat licence is the deployment administrator's to read, and its key is nobody's."""

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from httpx import AsyncClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.main import app
from app.repositories import user_repo
from app.services.seat_license import SeatLicenseService
from tests.billing_service import LICENSE_KEY, MANAGE_URL, BillingService

pytestmark = pytest.mark.anyio

URL = f"{settings.API_V1_STR}/admin/license"


def _sign_in(*, app_admin: bool) -> None:
    user = MagicMock(id=uuid4(), is_app_admin=app_admin, is_active=True)
    app.dependency_overrides[get_current_user] = lambda: user


@pytest.mark.security
async def test_someone_who_does_not_administer_the_deployment_is_refused(
    client: AsyncClient,
) -> None:
    _sign_in(app_admin=False)
    assert (await client.get(URL)).status_code == 403


async def test_an_installation_without_a_licence_says_so(client: AsyncClient) -> None:
    _sign_in(app_admin=True)
    response = await client.get(URL)
    assert response.status_code == 200
    body = response.json()
    assert body.pop("configured") is False
    assert set(body.values()) == {None}


@pytest.mark.security
async def test_the_administrator_reads_the_licence_and_never_its_key(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    billing = BillingService()
    billing.install(monkeypatch)
    billing.seats, billing.status = 10, "past_due"
    monkeypatch.setattr(user_repo, "count_active", AsyncMock(return_value=4))
    await SeatLicenseService(AsyncMock()).heartbeat()
    _sign_in(app_admin=True)

    response = await client.get(URL)

    body = response.json()
    assert body.pop("last_checked_at") and body.pop("expires_at")
    assert body == {
        "configured": True,
        "plan": "self_hosted",
        "status": "past_due",
        "seats": 10,
        "seats_used": 4,
        "manage_url": MANAGE_URL,
    }
    assert LICENSE_KEY not in response.text and billing.token()[:20] not in response.text
