from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class RecordViewIn(BaseModel):
    page_id: int
    duration_sec: int | None = None


class KpiOut(BaseModel):
    views: int
    active_users: int
    total_users: int
    docs_opened: int
    sensitive_views: int
    off_hours_views: int


class TrendPoint(BaseModel):
    label: str
    views: int


class TopDoc(BaseModel):
    id: int
    title: str
    category: str | None
    module_label: str | None
    views: int
    people: int
    sensitive: bool


class ModuleViews(BaseModel):
    slug: str
    label: str
    views: int


class HeatData(BaseModel):
    data: list[list[int]]  # 7 rows (Sun–Sat) × 24 cols (0–23h)
    max: int


class FeedUser(BaseModel):
    id: int
    name: str | None
    email: str
    avatar_url: str | None


class FeedPage(BaseModel):
    id: int
    title: str
    category: str | None
    module_label: str | None
    sensitive: bool


class FeedItem(BaseModel):
    id: int
    user: FeedUser
    page: FeedPage
    viewed_at: datetime
    duration_sec: int | None
    off_hours: bool


class PersonOut(BaseModel):
    id: int
    name: str | None
    email: str
    role: str
    avatar_url: str | None
    views: int
    docs: int
    sensitive_views: int
    top_module: str | None
    last_seen: datetime | None


class UntouchedDoc(BaseModel):
    id: int
    title: str
    category: str | None
    module_label: str | None


class AnalyticsSummary(BaseModel):
    range: int
    kpis: KpiOut
    trend: list[TrendPoint]
    top_docs: list[TopDoc]
    by_module: list[ModuleViews]
    heat: HeatData
    people: list[PersonOut]
    feed: list[FeedItem]
    untouched: list[UntouchedDoc]
