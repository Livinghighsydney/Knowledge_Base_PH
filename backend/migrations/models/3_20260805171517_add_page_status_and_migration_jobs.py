from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "migration_jobs" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "kind" VARCHAR(32) NOT NULL UNIQUE,
    "state" VARCHAR(16) NOT NULL,
    "total" INT NOT NULL,
    "processed" INT NOT NULL,
    "created" INT NOT NULL,
    "updated" INT NOT NULL,
    "skipped" INT NOT NULL,
    "failed" INT NOT NULL,
    "duplicates" JSONB NOT NULL,
    "errors" JSONB NOT NULL,
    "pending_media" JSONB NOT NULL,
    "message" VARCHAR(512),
    "started_at" TIMESTAMPTZ,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "finished_at" TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS "idx_migration_j_kind_89e511" ON "migration_jobs" ("kind");
COMMENT ON COLUMN "migration_jobs"."kind" IS 'PAPYRS_HANDBOOKS: papyrs_handbooks\nPAPYRS_EMPLOYEES: papyrs_employees';
COMMENT ON COLUMN "migration_jobs"."state" IS 'IDLE: idle\nRUNNING: running\nCOMPLETED: completed\nFAILED: failed\nPAUSED: paused';
        ALTER TABLE "pages" ADD "visibility" VARCHAR(16) NOT NULL DEFAULT 'general';
        ALTER TABLE "pages" ADD "status" VARCHAR(16) NOT NULL DEFAULT 'published';
        COMMENT ON COLUMN "pages"."source" IS 'MANUAL: manual\nGOOGLE_IMPORT: google_import\nWORDPRESS: wordpress\nPAPYRS: papyrs';
        COMMENT ON COLUMN pages."visibility" IS 'GENERAL: general\nSTAFF_ONLY: staff_only';
COMMENT ON COLUMN pages."status" IS 'DRAFT: draft\nPUBLISHED: published';
        CREATE INDEX IF NOT EXISTS "idx_pages_visibil_a52f71" ON "pages" ("visibility");
        CREATE INDEX IF NOT EXISTS "idx_pages_status_c03596" ON "pages" ("status");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "idx_pages_status_c03596";
        DROP INDEX IF EXISTS "idx_pages_visibil_a52f71";
        ALTER TABLE "pages" DROP COLUMN "visibility";
        ALTER TABLE "pages" DROP COLUMN "status";
        COMMENT ON COLUMN "pages"."source" IS 'MANUAL: manual\nGOOGLE_IMPORT: google_import\nWORDPRESS: wordpress';
        DROP TABLE IF EXISTS "migration_jobs";"""


MODELS_STATE = (
    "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"
    "dvWHRPZQXXzijvbHn5ke/f4/rY5FAw=="
)
