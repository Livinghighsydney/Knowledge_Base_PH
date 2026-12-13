from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE INDEX IF NOT EXISTS ix_pages_active_category
            ON pages(category) WHERE archived_at IS NULL;
        CREATE INDEX IF NOT EXISTS ix_page_assignments_user_id
            ON page_assignments(user_id);
    """


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS ix_pages_active_category;
        DROP INDEX IF EXISTS ix_page_assignments_user_id;
    """
