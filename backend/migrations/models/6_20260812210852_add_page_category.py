from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "pages" ADD "category" VARCHAR(16);
        COMMENT ON COLUMN "pages"."visibility" IS 'GENERAL: general\nSTAFF_ONLY: staff_only\nRESTRICTED: restricted';
        COMMENT ON COLUMN pages."category" IS 'PROPERTIES: properties\nDEPARTMENTS: departments\nCOMPANY: company\nEMPLOYEES: employees\nPOLICIES: policies\nARCHIVE: archive';
        CREATE INDEX IF NOT EXISTS "idx_pages_categor_fc2ad9" ON "pages" ("category");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "idx_pages_categor_fc2ad9";
        ALTER TABLE "pages" DROP COLUMN "category";
        COMMENT ON COLUMN "pages"."visibility" IS 'GENERAL: general\nSTAFF_ONLY: staff_only';"""


MODELS_STATE = (
    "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"
)
