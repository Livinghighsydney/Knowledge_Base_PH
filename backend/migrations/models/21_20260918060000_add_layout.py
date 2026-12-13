from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "modules" ADD "layout" JSONB;
        ALTER TABLE "department_sections" ADD "layout" JSONB;"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "department_sections" DROP COLUMN "layout";
        ALTER TABLE "modules" DROP COLUMN "layout";"""


MODELS_STATE = (
    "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"
)
