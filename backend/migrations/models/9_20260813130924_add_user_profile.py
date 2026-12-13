from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" ADD "username" VARCHAR(150) UNIQUE;
        ALTER TABLE "users" ADD "avatar_url" VARCHAR(512);"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "uid_users_usernam_266d85";
        ALTER TABLE "users" DROP COLUMN "username";
        ALTER TABLE "users" DROP COLUMN "avatar_url";"""


MODELS_STATE = (
    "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"
    "5of3nJ9OjP/wNyOY9c"
)
