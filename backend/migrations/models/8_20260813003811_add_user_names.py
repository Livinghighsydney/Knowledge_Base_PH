from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" ADD "first_name" VARCHAR(80);
        ALTER TABLE "users" ADD "last_name" VARCHAR(80);"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" DROP COLUMN "first_name";
        ALTER TABLE "users" DROP COLUMN "last_name";"""


MODELS_STATE = (
    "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"
    "tvxkznore/0ncw6QXXzlhva3lwyP/vo/gwmqGQ=="
)
