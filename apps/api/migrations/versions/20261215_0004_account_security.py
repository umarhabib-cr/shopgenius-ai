"""Add account security sessions and action tokens."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0004"
down_revision = "20261215_0003"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("users") and "email_verified" not in {c["name"] for c in inspector.get_columns("users")}:
        op.add_column("users", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.false()))
    if not inspector.has_table("refresh_sessions"):
        op.create_table(
            "refresh_sessions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_refresh_sessions_user_id", "refresh_sessions", ["user_id"])
        op.create_index("ix_refresh_sessions_token_hash", "refresh_sessions", ["token_hash"], unique=True)
    if not inspector.has_table("account_action_tokens"):
        op.create_table(
            "account_action_tokens",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("purpose", sa.String(30), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_account_action_tokens_user_id", "account_action_tokens", ["user_id"])
        op.create_index("ix_account_action_tokens_purpose", "account_action_tokens", ["purpose"])
        op.create_index("ix_account_action_tokens_token_hash", "account_action_tokens", ["token_hash"], unique=True)


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("account_action_tokens"):
        op.drop_table("account_action_tokens")
    if inspector.has_table("refresh_sessions"):
        op.drop_table("refresh_sessions")
    if inspector.has_table("users") and "email_verified" in {c["name"] for c in inspector.get_columns("users")}:
        op.drop_column("users", "email_verified")
