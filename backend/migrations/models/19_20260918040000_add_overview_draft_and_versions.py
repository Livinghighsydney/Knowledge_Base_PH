from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "modules" ADD "overview_draft" TEXT;
        CREATE TABLE IF NOT EXISTS "module_overview_versions" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "html" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL,
    "created_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL,
    "module_id" INT NOT NULL REFERENCES "modules" ("id") ON DELETE CASCADE
);
        CREATE INDEX IF NOT EXISTS "idx_mod_ovr_ver_module" ON "module_overview_versions" ("module_id");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS "module_overview_versions";
        ALTER TABLE "modules" DROP COLUMN "overview_draft";"""


MODELS_STATE = (
    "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"
)
