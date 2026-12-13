"""Seed the first Admin (or Super Admin) user.

The invite flow needs an existing admin to send invites, but there's no public
"make me admin" endpoint by design. Run this once to bootstrap that first admin:

    python -m app.cli.seed_admin --email you@livinghigh.com.ph --role super_admin

The password is prompted for (not echoed) unless --password is given.
Pass --force to reset the password / re-activate an existing account.
"""
import argparse
import asyncio
import getpass

from tortoise import Tortoise

from app.core.database import TORTOISE_ORM
from app.core.logging import get_logger, setup_logging
from app.core.security.password import hash_password
from app.models.enums import UserRole
from app.models.user import User

logger = get_logger(__name__)


async def seed_admin(email: str, password: str, force: bool, role: UserRole = UserRole.ADMIN) -> None:
    await Tortoise.init(config=TORTOISE_ORM)
    try:
        existing = await User.get_or_none(email=email)
        if existing and not force:
            logger.warning("User %s already exists — pass --force to update it", email)
            return

        if existing:
            existing.hashed_password = hash_password(password)
            existing.role = role
            existing.is_active = True
            existing.invite_token = None
            existing.invite_expires_at = None
            await existing.save()
            logger.info("Updated existing user %s to active %s", email, role.value)
        else:
            await User.create(
                email=email,
                hashed_password=hash_password(password),
                role=role,
                is_active=True,
            )
            logger.info("Created %s %s", role.value, email)
    finally:
        await Tortoise.close_connections()


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the first admin user.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", help="Omit to be prompted (keeps it out of shell history)")
    parser.add_argument("--role", choices=[UserRole.ADMIN.value, UserRole.SUPER_ADMIN.value],
                        default=UserRole.ADMIN.value)
    parser.add_argument("--force", action="store_true", help="Update if user exists")
    args = parser.parse_args()

    password = args.password
    if not password:
        password = getpass.getpass("Password: ")
        if password != getpass.getpass("Repeat password: "):
            raise SystemExit("Passwords do not match")
    if len(password) < 8:
        raise SystemExit("Password must be at least 8 characters")

    setup_logging()
    asyncio.run(seed_admin(args.email.strip().lower(), password, args.force, UserRole(args.role)))


if __name__ == "__main__":
    main()
