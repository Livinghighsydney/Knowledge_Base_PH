from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "page_assignments" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "level" VARCHAR(8) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "assigned_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL,
    "page_id" INT NOT NULL REFERENCES "pages" ("id") ON DELETE CASCADE,
    "user_id" INT NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
    CONSTRAINT "uid_page_assign_page_id_751f0c" UNIQUE ("page_id", "user_id")
);
COMMENT ON COLUMN "page_assignments"."level" IS 'VIEW: view\nEDIT: edit';
        COMMENT ON COLUMN "pages"."department" IS 'MARKETING: marketing\nACCOUNTING: accounting\nLEASING: leasing\nHELPDESK: helpdesk\nDIRECTORS: directors\nCLEANING: cleaning\nMAINTENANCE: maintenance\nLEADERSHIP: leadership\nONSHORE: onshore\nOFFSHORE: offshore';"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        COMMENT ON COLUMN "pages"."department" IS 'MARKETING: marketing\nACCOUNTING: accounting\nLEASING: leasing\nHELPDESK: helpdesk\nDIRECTORS: directors\nCLEANING: cleaning\nMAINTENANCE: maintenance\nONSHORE: onshore\nOFFSHORE: offshore';
        DROP TABLE IF EXISTS "page_assignments";"""


MODELS_STATE = (
    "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"
)
