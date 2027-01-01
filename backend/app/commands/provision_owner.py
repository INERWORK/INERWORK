"""Set an empty installation up for the person who will own it, without choosing their password.

Usage:
    project cmd provision-owner --email ana@example.com --name "Ana Ruiz" --org "Acme"

What runs after a managed installation's first start. It differs from `bootstrap`
in what it leaves out - a model, a key and an agent - and in the password: one is
generated because an account needs it, and it is neither printed nor kept, so the
owner enters through the link the licence heartbeat reports.

Running it again changes nothing and sends another heartbeat.
"""

import asyncio
import secrets

import click
from pydantic import ValidationError

from app.commands import command, info, success, warning
from app.commands.bootstrap import _organization_name, _resolve_organization
from app.core.background import drain
from app.core.config import settings
from app.core.exceptions import AppException, ConflictError
from app.db.session import get_db_context
from app.repositories import user_repo
from app.schemas.deployment_settings import DeploymentSettingsUpdate
from app.schemas.user import UserCreate
from app.services import seat_license
from app.services.deployment_settings import DeploymentSettingsService
from app.services.user import UserService

_TAKEN = "This installation already belongs to another account."


@command("provision-owner", help="Create an empty installation's owner and organization")
@click.option("--email", required=True, help="The owner's address")
@click.option("--name", required=True, help="The owner's name")
@click.option(
    "--org",
    "org_name",
    required=True,
    callback=lambda _ctx, _param, value: _organization_name(value),
    help="The name of the owner's organization",
)
def provision_owner(email: str, name: str, org_name: str) -> None:
    """Create the first account, its organization and an invite-only sign-up policy."""
    try:
        account = UserCreate(email=email, full_name=name, password=secrets.token_urlsafe(32))
    except ValidationError as invalid:
        # Never the error itself: it repeats the generated password.
        problem = invalid.errors()[0]
        raise click.BadParameter(f"{problem['loc'][0]}: {problem['msg']}") from None
    asyncio.run(_provision(account, org_name))


async def _provision(account: UserCreate, org_name: str) -> None:
    try:
        await _create_owner(account, org_name)
    except AppException as refused:
        raise click.ClickException(refused.message) from refused
    await _report()
    await drain()


async def _create_owner(account: UserCreate, org_name: str) -> None:
    """Everything in one transaction, so an owner that exists is an owner fully set up."""
    async with get_db_context() as db:
        users = UserService(db)
        if await users.has_any():
            owner = await user_repo.first_app_admin(db)
            if owner is None or owner.email != account.email:
                raise ConflictError(message=_TAKEN)
            info(f"Owner {owner.email} already exists")
            return
        user = await users.register(account)
        if not user.is_app_admin:
            # Somebody signed up between the check above and the registration.
            raise ConflictError(message=_TAKEN)
        await users.prove_address(user, email=user.email, method="operator")
        await _resolve_organization(db, user.id, org_name, new_owner=True)
        await DeploymentSettingsService(db).update(
            actor_user_id=user.id, data=DeploymentSettingsUpdate(signup_mode="invite_only")
        )
    success(f"Created owner {account.email}")


async def _report() -> None:
    if settings.INERWORK_LICENSE_KEY is None:
        info("No licence configured")
        return
    async with seat_license.own_redis(), get_db_context() as db:
        confirmed = await seat_license.SeatLicenseService(db).heartbeat()
    if confirmed:
        success("Licence confirmed")
    else:
        warning("The licence service did not confirm the licence; the worker will try again")
