"""A billing service that signs licences, for the seat licence's tests."""

import base64
import json
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from pydantic import SecretStr

from app.core.config import settings
from app.services import seat_license

LICENSE_KEY = "inw_lic_" + "k" * 43
INSTALLATION = UUID("7b0f6c1e-4f5e-4b58-9d0e-0a7a3f1f2c11")
MANAGE_URL = "https://inerwork.example/asientos"


def public_key(key: Ed25519PrivateKey) -> str:
    return base64.urlsafe_b64encode(key.public_key().public_bytes_raw()).rstrip(b"=").decode()


class BillingService:
    """Answers heartbeats with whatever licence it is set to, or not at all."""

    def __init__(self) -> None:
        self.key = Ed25519PrivateKey.generate()
        self.seats = 1
        self.status = "active"
        self.down: Callable[[], httpx.Response] | None = None
        self.requests: list[httpx.Request] = []

    def token(self, **changes: object) -> str:
        now = datetime.now(UTC)
        claims: dict[str, object] = {
            "iss": "inerwork-cloud",
            "sub": "lic-1",
            "aud": str(INSTALLATION),
            "iat": now,
            "exp": now + timedelta(days=14),
            "plan": "self_hosted",
            "seats": self.seats,
            "status": self.status,
            "manage_url": MANAGE_URL,
        }
        return jwt.encode(claims | changes, self.key, algorithm="EdDSA")

    def answer(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.down is not None:
            return self.down()
        return httpx.Response(200, json={"token": self.token(), "next_check_seconds": 900})

    @property
    def reports(self) -> list[dict[str, object]]:
        return [json.loads(request.content) for request in self.requests]

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """License this process, with nothing confirmed yet and no Redis."""
        monkeypatch.setattr(settings, "INERWORK_LICENSE_KEY", SecretStr(LICENSE_KEY))
        monkeypatch.setattr(settings, "INERWORK_LICENSE_URL", "https://cobro.example/base/")
        monkeypatch.setattr(settings, "INERWORK_LICENSE_PUBLIC_KEY", public_key(self.key))
        monkeypatch.setattr(settings, "INERWORK_INSTALLATION_ID", INSTALLATION)
        monkeypatch.setattr(settings, "INERWORK_MANAGED", False)
        monkeypatch.setattr(seat_license, "_redis", None)
        monkeypatch.setattr(seat_license, "_remembered", None)
        monkeypatch.setattr(seat_license, "_refreshed_at", None)
        real = httpx.AsyncClient

        def client(*, timeout: float) -> httpx.AsyncClient:
            return real(transport=httpx.MockTransport(self.answer), timeout=timeout)

        monkeypatch.setattr("app.services.seat_license.httpx.AsyncClient", client)
