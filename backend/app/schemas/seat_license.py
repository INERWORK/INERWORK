"""What the billing service signs, and what an administrator is shown of it."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.base import BaseSchema

LicensePlan = Literal["cloud", "self_hosted"]
LicenseStatus = Literal["active", "past_due", "suspended", "canceled"]


class LicenseClaims(BaseModel):
    """The verified contents of a licence token."""

    model_config = ConfigDict(frozen=True)

    sub: str
    exp: datetime
    plan: LicensePlan
    seats: int = Field(ge=1)
    status: LicenseStatus
    manage_url: str


class Heartbeat(BaseModel):
    """What an installation reports about itself."""

    installation_id: UUID
    version: str
    seats_used: int
    owner_setup_url: str | None


class HeartbeatAnswer(BaseModel):
    token: str


class StoredLicense(BaseModel):
    """The last valid token, as received: it is verified again on every read."""

    token: str
    checked_at: datetime


class SeatLicenseRead(BaseSchema):
    """The installation's licence. `status` is `expired` once the last token ran out, and null
    when there is no licence or none was ever confirmed."""

    configured: bool
    plan: LicensePlan | None = None
    status: LicenseStatus | Literal["expired"] | None = None
    seats: int | None = None
    seats_used: int | None = None
    manage_url: str | None = None
    last_checked_at: datetime | None = None
    expires_at: datetime | None = None
