from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" ADD "reset_token" VARCHAR(255);
        ALTER TABLE "users" ADD "reset_expires_at" TIMESTAMPTZ;
        CREATE INDEX IF NOT EXISTS "idx_users_reset_t_2edb65" ON "users" ("reset_token");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "idx_users_reset_t_2edb65";
        ALTER TABLE "users" DROP COLUMN "reset_token";
        ALTER TABLE "users" DROP COLUMN "reset_expires_at";"""


MODELS_STATE = (
    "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"
)
