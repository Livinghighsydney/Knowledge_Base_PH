from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "department_sections" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "department" VARCHAR(32) NOT NULL UNIQUE,
    "label" VARCHAR(120),
    "icon" VARCHAR(40),
    "order" INT NOT NULL DEFAULT 100,
    "hidden" BOOL NOT NULL DEFAULT False,
    "staff_access" BOOL NOT NULL DEFAULT True,
    "allowed_teams" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_by_id" INT REFERENCES "users" ("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_department_sections_department" ON "department_sections" ("department");
CREATE INDEX IF NOT EXISTS "idx_department_sections_order" ON "department_sections" ("order");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS "department_sections";"""


MODELS_STATE = (
    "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"
    "do+ws2kx4wJ7uH4zNT42xrrVeq0rw/i8PEDGmgHsjAm5Xx4tY+ndfsf4qutJH+j5LnmCMO"
    "kz0K+NQVczl10onBDqxUrF63vn+BG0mx8otADvMZcIOXHivMiUtlsdvaFw5AgP7nrxwWA0"
    "xPG5YE2j2+/o0UGoNvF8Lo2dEb7W2h3eNAHI5b/72t0wOu0WhAH/rX3R2vzMMqtpGJ/bek"
    "MBjwDxg8ssm5B7dCDngjHC4ryrNWXgsv/+CsqOxX3lU8JdIlCo5jGNkZRWfGZIXD+XdJZW"
    "kMYGqwCdKYSks+BDvUe+L0RnCiHpzNMZv0gF2EwAkszCobGh7yL+rQYhL3MWJV3MW3cxQ0"
    "oJFZqSBCGnY+vT4UPMPwhgedBBQGRWCkA5OVufHA8GQemJDNWZCylI/ZIXdvOZAQboZtGP"
    "LHIvp0K/hsv2CIMdMsYlY1yRfoxw9NmlDaY9B5W7+9B2dyHc9joRIS10EOuQaVk0aHltZS"
    "QI8F6WS6YyClSvKBBY5tCvq70liBqet7H940wgZog9CZd552CS6vWpLpMTzxJdKi9qYI5s"
    "n+UxD3xCETM8Qcjv+b3ge34TVpbDviIZdQGQrMtsU2mTCZ06zL8/JnjecAoisw2fzTaM6C"
    "rSKxMNsydjphbVQeUYapAie1ZqT8ZXVluTSR9pSdbFknyANBA0JVOQGho4O/kcLt9UIsZ6"
    "3L2G7J6erFWDe7KiBpdfy2l7hH9NlIlo2SnI/qOLR65of3tN9+iv/wOkXNG1"
)
