from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "idx_pages_departm_197c80";
        ALTER TABLE "pages" ADD "department" VARCHAR(16);
        ALTER TABLE "pages" DROP COLUMN "department_name";
        COMMENT ON COLUMN pages."department" IS 'MARKETING: marketing\nACCOUNTING: accounting\nLEASING: leasing\nHELPDESK: helpdesk\nDIRECTORS: directors\nCLEANING: cleaning\nMAINTENANCE: maintenance';
        CREATE INDEX IF NOT EXISTS "idx_pages_departm_7a1787" ON "pages" ("department");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "idx_pages_departm_7a1787";
        ALTER TABLE "pages" ADD "department_name" VARCHAR(255);
        ALTER TABLE "pages" DROP COLUMN "department";
        CREATE INDEX IF NOT EXISTS "idx_pages_departm_197c80" ON "pages" ("department_name");"""


MODELS_STATE = (
    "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"
    "dazI0j"
)
