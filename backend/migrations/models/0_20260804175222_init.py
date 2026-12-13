from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "users" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "email" VARCHAR(255) NOT NULL UNIQUE,
    "hashed_password" VARCHAR(255),
    "role" VARCHAR(16) NOT NULL,
    "is_active" BOOL NOT NULL,
    "invite_token" VARCHAR(255),
    "invite_expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "invited_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_users_email_133a6f" ON "users" ("email");
CREATE INDEX IF NOT EXISTS "idx_users_invite__5fa2b6" ON "users" ("invite_token");
COMMENT ON COLUMN "users"."role" IS 'ADMIN: admin\nSTAFF: staff';
CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "action" VARCHAR(64) NOT NULL,
    "entity_type" VARCHAR(64) NOT NULL,
    "entity_id" VARCHAR(64),
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL,
    "actor_id" INT REFERENCES "users" ("id") ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS "aerich" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "version" VARCHAR(255) NOT NULL,
    "app" VARCHAR(100) NOT NULL,
    "content" JSONB NOT NULL
);"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        """


MODELS_STATE = (
    "eJztmm1v4jgQgP9KlE89qbcqHGVXfIMWtNzysirp7mnvTpZJhmDVsanttEW9/veTnUBeCJ"
    "SwpWpZvpWxxx4/Yw8zUx7tgHtA5YdrCcJuWI82wwHYDSsjP7VsPJslUi1QeEzNxFCCMBI8"
    "lkpgV9kNa4KphFPL9kC6gswU4cxuWCykVAu5K5UgzE9EISO3ISDFfVBTY8jf/55aNmEePI"
    "BcfJzdoAkB6mXsJJ7e28iRms+MrMtUx0zUu42Ry2kYsGTybK6mnC1nE6a01AcGAivQyysR"
    "avO1dfExFyeKLE2mRCamdDyY4JCq1HHHKJHZCA2GDhq1HYTsEoBczjRcwpSm8Wj72oTfq5"
    "Xax9qnP+q1T6eWbcxcSj4+RVsnYCJFg2fg2E9mHCsczTCME6gQYEJXuV5MsSgGu1TIsZVK"
    "5NkuSL5duAF+QBSYr6aa6Pn5BpTfmlcXn5tXJ9Xz89/0llxgN3oWg3ioGo1p3gnfKZZT8N"
    "AMS3nPhVeGdIHqTsxjokvkiykJ8+QRHwZ0wSkUk26zMDC0u0wqzFxYob7QfZnrvQ1rWyo8"
    "mdjlcNvNy3530LCwFxD2Dxs5zU6nYSUrlXRDpb6FFyr1tU7QQ1kfEImwq8hdgSNanFPAbE"
    "3gTuvlnDDmnO7LC0vJHq78Brat4bCnVw6kvKVG0HVykK/7rfbVScWwl7eUKEiH9hRxdkeU"
    "/mq9AVYmzuT19hRkDiywx9TgYUYESITVKvJLrECRADZizy6QY+/FK3xY/PH+wv0G8k633x"
    "45zf7XzAO4bDptPVI10nlOepKPQctFrO9d57OlP1o/hoO2ocml8oXZMZnn/LC1TThUHDF+"
    "j7CXZrIQL0QZn7sCNPcdnJ3VfAEv7xTj9vniBGBvyOg8voHvxO3xY9no9XDm7ej1rObR62"
    "/4scfW5+O7h8ZzVK7wzOs9X4O+/SD+ElWorusnN4VFaMJsFXSHCyA++wLzlbw9RzbXx3hf"
    "hGN8iTQxUeD7ZTdk9XpxhjygECWFo7ZjDa57PdvQHmP35h4LD23EDrIgQ481O1+ugGJzll"
    "+EdyYG4NAjClHu/ySipl6nx/0DwqTvF6/y1L3K3LjVoaAa5CWYYd8cSe+td8rjKuhSplGu"
    "71RmHXdsVx5Mu1K3Bnip6jbReL2OzqtVtvXaFoVtvba2rtVD2bIWmCJqHkEq0xXOqh1Rb4"
    "+6KE48C5ocaDv45SmPYcJFwV3+czQcFCNONPIVG3GV9Z9FiXyHKfwGrhpFpipb8DzpN//K"
    "o77oDVv5cksv0MpxxxMV5YXbYl8qHKnvTv3YofoVO1TYVVyUa1OkVY4dimc7FAbXsTnxTH"
    "MifalK9yX2WlGCIO60sJ6MRjZXk8mcYyV5KJXkHQhZspRMqRxggbOX/5LqR1WmWI+mHyDd"
    "ytnZNr+wODtb/xMLPZbL9jhTED3tbbPslMpP5dlvjfbTKyTaK/nBa36ZPf0PBHhd9A=="
)
