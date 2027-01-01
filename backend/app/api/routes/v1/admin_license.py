"""The installation's seat licence, for whoever administers the deployment.

`CurrentAppAdmin` alone, never a `Perm`: seats are counted across every
organization of the installation.
"""

from typing import Any

from fastapi import APIRouter

from app.api.deps import CurrentAppAdmin, SeatLicenseSvc
from app.schemas.seat_license import SeatLicenseRead

router = APIRouter()


@router.get("", response_model=SeatLicenseRead)
async def read_seat_license(service: SeatLicenseSvc, _: CurrentAppAdmin) -> Any:
    """Seats, seats in use and when the licence was last confirmed. The key is never returned."""
    return await service.read()
