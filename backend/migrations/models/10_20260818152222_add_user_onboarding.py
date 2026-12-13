from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" ADD "onboarding_seen_role" VARCHAR(16);"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" DROP COLUMN "onboarding_seen_role";"""


MODELS_STATE = (
    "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"
)
