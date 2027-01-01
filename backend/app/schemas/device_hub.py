"""The person's computers that are connected now, as the console lists them."""

from datetime import datetime
from uuid import UUID

from app.schemas.base import BaseSchema
from app.services.device_hub import HostInfo


class ConnectedComputer(BaseSchema):
    """One computer with an Inerwork app or host connected to this server now."""

    id: UUID
    """The computer's app session: the `device_id` a chat's local target names."""
    platform: str
    version: str
    connected_at: datetime
    sandbox_modes: list[str]
    host: HostInfo | None = None
    """A headless host's name, shared folders and coding agents; `None` for a desktop app."""


class ConnectedComputerList(BaseSchema):
    items: list[ConnectedComputer]
