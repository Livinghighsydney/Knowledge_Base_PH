"""Comment controller — create, list, and delete page-builder discussion comments."""
from fastapi import HTTPException, status

from app.core.logging import get_logger
from app.models.comment import Comment
from app.models.enums import MANAGER_ROLES
from app.models.user import User
from app.schemas.comment import CommentCreate

logger = get_logger(__name__)

_VALID_ENTITY_TYPES = frozenset({"module", "department"})


def _out(c: Comment) -> dict:
    author = c.author
    name = (
        getattr(author, "username", None)
        or f"{author.first_name or ''} {author.last_name or ''}".strip()
        or author.email
    )
    return {
        "id": c.id,
        "entity_type": c.entity_type,
        "entity_id": c.entity_id,
        "content": c.content,
        "author_id": c.author_id,
        "author_name": name,
        "author_avatar": getattr(author, "avatar_url", None),
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }


async def list_comments(entity_type: str, entity_id: str) -> list[dict]:
    comments = (
        await Comment.filter(entity_type=entity_type, entity_id=entity_id)
        .select_related("author")
        .order_by("created_at")
    )
    return [_out(c) for c in comments]


async def create_comment(user: User, payload: CommentCreate) -> dict:
    if payload.entity_type not in _VALID_ENTITY_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid entity_type")
    comment = await Comment.create(
        entity_type=payload.entity_type,
        entity_id=payload.entity_id.strip(),
        author_id=user.id,
        content=payload.content.strip(),
    )
    await comment.fetch_related("author")
    logger.info(
        "Comment created entity=%s/%s by user=%s",
        comment.entity_type, comment.entity_id, user.id,
    )
    return _out(comment)


async def delete_comment(user: User, comment_id: int) -> None:
    comment = await Comment.get_or_none(id=comment_id)
    if comment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comment not found")
    if comment.author_id != user.id and user.role not in MANAGER_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot delete this comment")
    await comment.delete()
    logger.info("Comment %s deleted by user=%s", comment_id, user.id)
