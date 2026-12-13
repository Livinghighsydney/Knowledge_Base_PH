from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE "comments" (
            "id"          SERIAL       NOT NULL PRIMARY KEY,
            "entity_type" VARCHAR(32)  NOT NULL,
            "entity_id"   VARCHAR(64)  NOT NULL,
            "author_id"   INT          NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
            "content"     TEXT         NOT NULL,
            "created_at"  TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updated_at"  TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX "comment_entity_idx" ON "comments" ("entity_type", "entity_id");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS "comments";"""


MODELS_STATE = ""
