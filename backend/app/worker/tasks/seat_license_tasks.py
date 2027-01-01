"""The seat licence's heartbeat."""

from app.core.config import settings
from app.db.session import get_worker_db_context
from app.services import seat_license


async def seat_license_heartbeat() -> str:
    if settings.INERWORK_LICENSE_KEY is None:
        return "disabled"
    async with seat_license.own_redis(), get_worker_db_context() as db:
        confirmed = await seat_license.SeatLicenseService(db).heartbeat()
    return "confirmed" if confirmed else "kept_last"
