"""Comment view — page-builder discussion threads.

Any authenticated user may read and post; users can delete their own comments,
managers can delete any comment.
"""
from fastapi import APIRouter, Depends, status

from app.controllers import comment_controller
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.comment import CommentCreate, CommentOut

router = APIRouter(tags=["comments"])


@router.get("", response_model=list[CommentOut])
async def list_comments(
    entity_type: str,
    entity_id: str,
    user: User = Depends(get_current_user),
) -> list:
    """Comments for a given entity (module or department)."""
    return await comment_controller.list_comments(entity_type, entity_id)


@router.post("", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
async def create_comment(
    payload: CommentCreate,
    user: User = Depends(get_current_user),
) -> dict:
    return await comment_controller.create_comment(user, payload)


@router.delete("/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
    comment_id: int,
    user: User = Depends(get_current_user),
) -> None:
    await comment_controller.delete_comment(user, comment_id)
