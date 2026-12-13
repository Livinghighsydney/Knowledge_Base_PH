"""Comment request/response schemas."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CommentCreate(BaseModel):
    entity_type: str
    entity_id: str
    content: str = Field(min_length=1, max_length=4000)


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entity_type: str
    entity_id: str
    content: str
    author_id: int
    author_name: str
    author_avatar: str | None = None
    created_at: datetime
    updated_at: datetime
