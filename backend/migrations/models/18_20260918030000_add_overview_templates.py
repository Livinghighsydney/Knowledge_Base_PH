from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "overview_templates" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "name" VARCHAR(120) NOT NULL,
    "html" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL,
    "created_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL
);"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS "overview_templates";"""


MODELS_STATE = (
    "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"
    "sOVUvZKcjpvYuvXND+8yXNo//8H5y7aBw="
)
