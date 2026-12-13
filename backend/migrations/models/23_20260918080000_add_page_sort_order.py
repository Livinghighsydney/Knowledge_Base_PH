from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """ALTER TABLE "pages" ADD "sort_order" INT;"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """ALTER TABLE "pages" DROP COLUMN "sort_order";"""


MODELS_STATE = ""
