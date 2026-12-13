from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS "module_overview_versions";
        DROP TABLE IF EXISTS "overview_templates";
        ALTER TABLE "modules" DROP COLUMN IF EXISTS "overview_draft";
        ALTER TABLE "modules" DROP COLUMN IF EXISTS "overview";"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "modules" ADD "overview" TEXT;
        ALTER TABLE "modules" ADD "overview_draft" TEXT;"""


MODELS_STATE = (
    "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"
    "cFT0XR"
)
