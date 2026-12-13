"""User view — invites & role changes (Admin), team management (Manager)."""
import asyncio
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.controllers import user_controller
from app.core.logging import get_logger
from app.core.uploads import MIME_EXT, validate_upload
from app.dependencies.auth import get_current_user, require_admin, require_manager
from app.models.user import User
from app.schemas.user import (
    InviteCreate, InviteOut, ProfileUpdate, RoleUpdate, TeamsUpdate, UserOut,
)
from app.services import storage

logger = get_logger(__name__)
router = APIRouter(tags=["users"])

# Avatars: images only, kept small. Stored in the "avatars/" Cloudinary folder.
_AVATAR_MAX_BYTES = 5 * 1024 * 1024  # 5 MB


@router.post("/invite", response_model=InviteOut, status_code=201)
async def invite_user(payload: InviteCreate, admin: User = Depends(require_admin)) -> InviteOut:
    """Admin invites a user (emails the link if SMTP is configured)."""
    logger.debug("POST /users/invite by admin=%s", admin.id)
    user, email_sent = await user_controller.create_invite(admin, payload)
    return InviteOut(
        email=user.email,
        role=user.role,
        teams=user.teams or [],
        invite_token=user.invite_token,
        invite_expires_at=user.invite_expires_at,
        email_sent=email_sent,
    )


@router.post("/{user_id}/resend-invite", response_model=InviteOut)
async def resend_invite(user_id: int, admin: User = Depends(require_admin)) -> InviteOut:
    """Admin resends an invite to a pending (inactive) user."""
    logger.debug("POST /users/%s/resend-invite by admin=%s", user_id, admin.id)
    user, email_sent = await user_controller.resend_invite(admin, user_id)
    return InviteOut(
        email=user.email,
        role=user.role,
        teams=user.teams or [],
        invite_token=user.invite_token,
        invite_expires_at=user.invite_expires_at,
        email_sent=email_sent,
    )


@router.get("", response_model=list[UserOut])
async def list_users(manager: User = Depends(require_manager)) -> list[User]:
    """List all users. Managers (GM/Admin) may view to manage team access."""
    return await user_controller.list_users()


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)) -> User:
    """The current user's own profile."""
    return user


@router.patch("/me", response_model=UserOut)
async def update_me(
    payload: ProfileUpdate, user: User = Depends(get_current_user)
) -> User:
    """Any user edits their own profile (name, username, avatar)."""
    logger.debug("PATCH /users/me by user=%s", user.id)
    return await user_controller.update_profile(user, payload)


@router.post("/me/onboarding", response_model=UserOut)
async def complete_onboarding(user: User = Depends(get_current_user)) -> User:
    """Mark the guided onboarding tour as seen for the current user's role."""
    logger.debug("POST /users/me/onboarding by user=%s", user.id)
    return await user_controller.complete_onboarding(user)


@router.post("/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...), user: User = Depends(get_current_user)
) -> dict:
    """Upload a profile picture to the `avatars/` storage folder and return its
    public URL. Persisting it on the profile is done via PATCH /users/me, which
    is the audited step."""
    if not storage.is_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Media storage is not configured on the server."
        )
    data = await file.read()
    if len(data) > _AVATAR_MAX_BYTES:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Image is too large (max 5 MB)."
        )

    # Trust the sniffed type, not the client's Content-Type/filename. Images only.
    content_type = validate_upload(data, ("image/",))
    key = f"avatars/{uuid.uuid4().hex}{MIME_EXT[content_type]}"
    try:
        url = await asyncio.to_thread(storage.upload_bytes, data, key, content_type)
    except Exception as exc:  # noqa: BLE001
        logger.error("Avatar upload failed for user=%s: %s", user.id, exc)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Upload to storage failed.")

    logger.info("Avatar uploaded by user=%s -> %s", user.id, url)
    return {"url": url}


@router.patch("/{user_id}/role", response_model=UserOut)
async def change_role(
    user_id: int, payload: RoleUpdate, admin: User = Depends(require_admin)
) -> User:
    """Admin changes a user's role (authority level)."""
    logger.debug("PATCH /users/%s/role by admin=%s", user_id, admin.id)
    return await user_controller.change_role(admin, user_id, payload.role)


@router.patch("/{user_id}/teams", response_model=UserOut)
async def set_teams(
    user_id: int, payload: TeamsUpdate, manager: User = Depends(require_manager)
) -> User:
    """GM/Admin sets a user's team memberships (which team docs they can see)."""
    logger.debug("PATCH /users/%s/teams by manager=%s", user_id, manager.id)
    return await user_controller.set_teams(manager, user_id, payload.teams)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: int, admin: User = Depends(require_admin)) -> None:
    """Admin permanently deletes a user account. Irreversible."""
    logger.debug("DELETE /users/%s by admin=%s", user_id, admin.id)
    await user_controller.delete_user(admin, user_id)
