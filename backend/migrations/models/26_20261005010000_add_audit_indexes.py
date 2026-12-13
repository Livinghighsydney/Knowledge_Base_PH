from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE INDEX IF NOT EXISTS ix_audit_created_at   ON audit_logs(created_at DESC);
        CREATE INDEX IF NOT EXISTS ix_audit_actor_id     ON audit_logs(actor_id);
        CREATE INDEX IF NOT EXISTS ix_audit_action       ON audit_logs(action);
        CREATE INDEX IF NOT EXISTS ix_audit_entity_type  ON audit_logs(entity_type);
    """


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP INDEX IF EXISTS ix_audit_created_at;
        DROP INDEX IF EXISTS ix_audit_actor_id;
        DROP INDEX IF EXISTS ix_audit_action;
        DROP INDEX IF EXISTS ix_audit_entity_type;
    """
