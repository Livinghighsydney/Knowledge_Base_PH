from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "users" ADD "teams" JSONB NOT NULL DEFAULT '[]';
        COMMENT ON COLUMN "pages"."department" IS 'MARKETING: marketing\nACCOUNTING: accounting\nLEASING: leasing\nHELPDESK: helpdesk\nDIRECTORS: directors\nCLEANING: cleaning\nMAINTENANCE: maintenance\nONSHORE: onshore\nOFFSHORE: offshore';
        COMMENT ON COLUMN "pages"."visibility" IS 'GENERAL: general\nSTAFF_ONLY: staff_only\nTEAM: team\nRESTRICTED: restricted';"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        COMMENT ON COLUMN "pages"."department" IS 'MARKETING: marketing\nACCOUNTING: accounting\nLEASING: leasing\nHELPDESK: helpdesk\nDIRECTORS: directors\nCLEANING: cleaning\nMAINTENANCE: maintenance';
        COMMENT ON COLUMN "pages"."visibility" IS 'GENERAL: general\nSTAFF_ONLY: staff_only\nRESTRICTED: restricted';
        ALTER TABLE "users" DROP COLUMN "teams";"""


MODELS_STATE = (
    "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"
)
