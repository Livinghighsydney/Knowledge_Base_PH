from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "modules" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "slug" VARCHAR(64) NOT NULL UNIQUE,
    "label" VARCHAR(120) NOT NULL,
    "icon" VARCHAR(40) NOT NULL,
    "order" INT NOT NULL,
    "is_builtin" BOOL NOT NULL,
    "grouping" VARCHAR(16),
    "default_type" VARCHAR(16) NOT NULL,
    "hidden" BOOL NOT NULL,
    "staff_access" BOOL NOT NULL,
    "allowed_teams" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_modules_slug_859ba0" ON "modules" ("slug");
CREATE INDEX IF NOT EXISTS "idx_modules_order_409a80" ON "modules" ("order");
        ALTER TABLE "pages" ALTER COLUMN "category" TYPE VARCHAR(64) USING "category"::VARCHAR(64);
        COMMENT ON COLUMN "pages"."category" IS NULL;"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        ALTER TABLE "pages" ALTER COLUMN "category" TYPE VARCHAR(16) USING "category"::VARCHAR(16);
        COMMENT ON COLUMN "pages"."category" IS 'PROPERTIES: properties\nDEPARTMENTS: departments\nCOMPANY: company\nEMPLOYEES: employees\nPOLICIES: policies\nARCHIVE: archive';
        DROP TABLE IF EXISTS "modules";"""


MODELS_STATE = (
    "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"
    "3PhC+fZZefCX+A7OKJT7S/vmV49Of/AS2Fsy0="
)
