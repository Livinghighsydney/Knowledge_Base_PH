from tortoise import BaseDBAsyncClient


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS page_views (
            id          SERIAL PRIMARY KEY,
            page_id     INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
            user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            viewed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            duration_sec INTEGER
        );
        CREATE INDEX ix_page_views_viewed_at ON page_views (viewed_at);
        CREATE INDEX ix_page_views_page_id   ON page_views (page_id);
        CREATE INDEX ix_page_views_user_id   ON page_views (user_id);
    """


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS page_views;
    """
