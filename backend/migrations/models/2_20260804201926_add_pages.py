from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "pages" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "type" VARCHAR(16) NOT NULL,
    "title" VARCHAR(512) NOT NULL,
    "content" TEXT,
    "embedding" JSONB,
    "address" VARCHAR(512),
    "suburb" VARCHAR(255),
    "bedrooms" INT,
    "bathrooms" INT,
    "department_name" VARCHAR(255),
    "source" VARCHAR(16) NOT NULL,
    "source_ref" VARCHAR(512),
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "updated_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_pages_type_777285" ON "pages" ("type");
CREATE INDEX IF NOT EXISTS "idx_pages_suburb_5e0f38" ON "pages" ("suburb");
CREATE INDEX IF NOT EXISTS "idx_pages_departm_197c80" ON "pages" ("department_name");
COMMENT ON COLUMN "pages"."type" IS 'BUILDING: building\nDEPARTMENT: department\nGENERAL: general\nWORDPRESS: wordpress';
COMMENT ON COLUMN "pages"."source" IS 'MANUAL: manual\nGOOGLE_IMPORT: google_import\nWORDPRESS: wordpress';
        COMMENT ON COLUMN "users"."role" IS 'SUPER_ADMIN: super_admin\nADMIN: admin\nSTAFF: staff';"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        COMMENT ON COLUMN "users"."role" IS 'ADMIN: admin\nSTAFF: staff';
        DROP TABLE IF EXISTS "pages";"""


MODELS_STATE = (
    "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"
    "8P95MHuQ=="
)
