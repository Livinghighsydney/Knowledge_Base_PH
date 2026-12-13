from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "app_settings" (
            "key" VARCHAR(100) NOT NULL PRIMARY KEY,
            "value" JSONB NOT NULL,
            "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """DROP TABLE IF EXISTS "app_settings";"""
