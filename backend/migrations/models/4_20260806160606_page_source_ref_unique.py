from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        COMMENT ON COLUMN "users"."role" IS 'SUPER_ADMIN: super_admin\nADMIN: admin\nGM: gm\nSTAFF: staff';
        COMMENT ON COLUMN "migration_jobs"."state" IS 'IDLE: idle\nRUNNING: running\nCOMPLETED: completed\nFAILED: failed\nPAUSED: paused\nAWAITING_COOKIE: awaiting_cookie';
        CREATE UNIQUE INDEX IF NOT EXISTS "uid_pages_source_57d5d1" ON "pages" ("source", "source_ref");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS "uid_pages_source_57d5d1";
        COMMENT ON COLUMN "users"."role" IS 'SUPER_ADMIN: super_admin\nADMIN: admin\nSTAFF: staff';
        COMMENT ON COLUMN "migration_jobs"."state" IS 'IDLE: idle\nRUNNING: running\nCOMPLETED: completed\nFAILED: failed\nPAUSED: paused';"""


MODELS_STATE = (
    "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"
    "mRA1QXX7ij/eU506M//g/EVluX"
)
