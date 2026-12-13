"""User controller — invites (with email), listing, and role changes."""
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger
from app.core.security.invites import generate_invite_token, invite_expiry
from app.dependencies.auth import invalidate_user_cache
from app.models.enums import ASSIGNABLE_ROLES, Department, UserRole
from app.models.user import User
from app.schemas.user import InviteCreate, ProfileUpdate
from app.services import email_service
from app.services.audit_service import record_audit

logger = get_logger(__name__)


async def create_invite(admin: User, payload: InviteCreate) -> tuple[User, bool]:
    """Create an inactive invited user and email them the link. Admin-only.

    Returns (user, email_sent).
    """
    normalized_email = payload.email.strip().lower()
    if await User.exists(email__iexact=normalized_email):
        raise HTTPException(status.HTTP_409_CONFLICT, "A user with this email already exists")
    if payload.role not in ASSIGNABLE_ROLES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That role cannot be assigned")

    teams = [t.value for t in payload.teams]
    user = await User.create(
        email=normalized_email,
        role=payload.role,
        teams=teams,
        is_active=False,
        invite_token=generate_invite_token(),
        invite_expires_at=invite_expiry(),
        invited_by_id=admin.id,
    )
    await record_audit(
        actor_id=admin.id, action="invite", entity_type="user", entity_id=user.id,
        after={"email": user.email, "role": user.role.value, "teams": teams},
    )

    email_sent = False
    link = f"{settings.frontend_origin.rstrip('/')}/accept-invite?token={user.invite_token}"
    if email_service.is_configured():
        try:
            await email_service.send_invite_email(user.email, link, user.role.value)
            email_sent = True
        except Exception as exc:  # noqa: BLE001 — never fail the invite on email trouble
            logger.warning("Invite email to %s failed: %s", user.email, exc)

    logger.info("Invite created for %s (role=%s, emailed=%s) by admin=%s",
                user.email, user.role, email_sent, admin.id)
    return user, email_sent


async def resend_invite(admin: User, user_id: int) -> tuple[User, bool]:
    """Regenerate invite token and re-send the invite email. Admin-only.

    Only valid for inactive (pending) users. Returns (user, email_sent).
    """
    target = await User.get_or_none(id=user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if target.is_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "User has already accepted their invite")

    target.invite_token = generate_invite_token()
    target.invite_expires_at = invite_expiry()
    await target.save(update_fields=["invite_token", "invite_expires_at"])
    await record_audit(
        actor_id=admin.id, action="resend_invite", entity_type="user", entity_id=target.id,
        after={"email": target.email},
    )

    email_sent = False
    link = f"{settings.frontend_origin.rstrip('/')}/accept-invite?token={target.invite_token}"
    if email_service.is_configured():
        try:
            await email_service.send_invite_email(target.email, link, target.role.value)
            email_sent = True
        except Exception as exc:  # noqa: BLE001
            logger.warning("Resend invite email to %s failed: %s", target.email, exc)

    logger.info("Invite resent for user=%s by admin=%s (emailed=%s)", target.id, admin.id, email_sent)
    return target, email_sent


async def list_users() -> list[User]:
    return await User.all().order_by("-created_at")


async def update_profile(user: User, payload: ProfileUpdate) -> User:
    """A user edits their own profile (name, username, avatar). Any authenticated
    user may call this for themselves. Every change is audited."""
    fields = payload.model_dump(exclude_unset=True)
    before: dict = {}
    changed: list[str] = []

    if "username" in fields:
        raw = (fields["username"] or "").strip()
        username = raw or None
        if username is not None:
            if len(username) < 3:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "Username must be at least 3 characters")
            clash = await User.filter(username__iexact=username).exclude(id=user.id).exists()
            if clash:
                raise HTTPException(status.HTTP_409_CONFLICT, "That username is already taken")
        if username != user.username:
            before["username"] = user.username
            user.username = username
            changed.append("username")

    for key in ("first_name", "last_name"):
        if key in fields:
            val = (fields[key] or "").strip() or None
            if val != getattr(user, key):
                before[key] = getattr(user, key)
                setattr(user, key, val)
                changed.append(key)

    if "avatar_url" in fields:
        val = (fields["avatar_url"] or "").strip() or None
        if val != user.avatar_url:
            before["avatar_url"] = user.avatar_url
            user.avatar_url = val
            changed.append("avatar_url")

    if not changed:
        return user

    await user.save(update_fields=[*changed, "updated_at"])
    await record_audit(
        actor_id=user.id, action="update_profile", entity_type="user",
        entity_id=user.id, before=before,
        after={k: getattr(user, k) for k in changed},
    )
    logger.info("Profile updated for user=%s (fields=%s)", user.id, changed)
    return user


async def complete_onboarding(user: User) -> User:
    """Mark the guided tour as seen for the user's current role.

    Idempotent per role. Stores the current authority role so the guide only
    re-launches automatically after the role actually changes. Audited like any
    other self-service mutation.
    """
    if user.onboarding_seen_role == user.role.value:
        return user
    before = {"onboarding_seen_role": user.onboarding_seen_role}
    user.onboarding_seen_role = user.role.value
    await user.save(update_fields=["onboarding_seen_role", "updated_at"])
    await record_audit(
        actor_id=user.id, action="complete_onboarding", entity_type="user",
        entity_id=user.id, before=before,
        after={"onboarding_seen_role": user.onboarding_seen_role},
    )
    logger.info("Onboarding completed for user=%s (role=%s)", user.id, user.role.value)
    return user


async def set_teams(manager: User, user_id: int, teams: list[Department]) -> User:
    """GM/Admin sets a user's team memberships (doc access). Managers keep all
    access regardless, so their memberships are informational."""
    target = await User.get_or_none(id=user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    before = {"teams": list(target.teams or [])}
    target.teams = [t.value for t in teams]
    await target.save(update_fields=["teams", "updated_at"])
    invalidate_user_cache(target.id)
    await record_audit(
        actor_id=manager.id, action="set_teams", entity_type="user",
        entity_id=target.id, before=before, after={"teams": target.teams},
    )
    logger.info("Teams of user=%s set to %s by manager=%s", target.id, target.teams, manager.id)
    return target


async def delete_user(admin: User, user_id: int) -> None:
    """Admin permanently deletes a user account. Irreversible.

    Super Admins (the founder) are protected, and an admin cannot delete their
    own account. Refresh tokens cascade; audit/page references null out, so the
    history of what the user did is preserved even after the account is gone.
    """
    target = await User.get_or_none(id=user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if target.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot delete your own account")
    if target.role == UserRole.SUPER_ADMIN:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "The founder's account cannot be deleted")

    before = {
        "email": target.email,
        "role": target.role.value,
        "teams": list(target.teams or []),
    }
    invalidate_user_cache(target.id)
    await target.delete()
    await record_audit(
        actor_id=admin.id, action="delete_user", entity_type="user",
        entity_id=user_id, before=before,
    )
    logger.info("User=%s (%s) permanently deleted by admin=%s", user_id, before["email"], admin.id)


async def change_role(admin: User, user_id: int, new_role: UserRole) -> User:
    """Admin changes another user's role. Super Admins are protected."""
    target = await User.get_or_none(id=user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if new_role not in ASSIGNABLE_ROLES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That role cannot be assigned")
    if target.role == UserRole.SUPER_ADMIN:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "The founder's role cannot be changed")

    before = {"role": target.role.value}
    target.role = new_role
    await target.save(update_fields=["role", "updated_at"])
    invalidate_user_cache(target.id)
    await record_audit(
        actor_id=admin.id, action="change_role", entity_type="user",
        entity_id=target.id, before=before, after={"role": new_role.value},
    )
    logger.info("Role of user=%s changed to %s by admin=%s", target.id, new_role.value, admin.id)
    return target
