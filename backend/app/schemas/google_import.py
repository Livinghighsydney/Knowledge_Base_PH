"""Schemas for the one-time Google Docs import."""
from pydantic import BaseModel

from app.models.enums import Department, PageType


class AuthUrlOut(BaseModel):
    url: str


class GoogleDoc(BaseModel):
    id: str
    name: str
    modifiedTime: str | None = None


class PreviewRequest(BaseModel):
    access_token: str
    file_id: str


class PreviewOut(BaseModel):
    title: str
    content: str
    already_imported: bool


class ImportCommit(BaseModel):
    access_token: str
    file_id: str
    type: PageType
    # optional classification / overrides supplied by staff at import time
    title: str | None = None
    address: str | None = None
    suburb: str | None = None
    bedrooms: int | None = None
    bathrooms: int | None = None
    department: Department | None = None
