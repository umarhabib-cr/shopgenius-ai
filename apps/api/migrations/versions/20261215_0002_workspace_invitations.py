"""Add workspace invitations.

The initial baseline currently creates tables from live metadata, so this
revision checks for the table to support both fresh databases and databases
that already applied the baseline before invitations were introduced.
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0002"
down_revision = "20261215_0001"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if not inspect(bind).has_table("workspace_invitations"):
        op.create_table(
            "workspace_invitations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invited_email", sa.String(length=320), nullable=False),
            sa.Column("role", sa.String(length=20), nullable=False, server_default="member"),
            sa.Column("token_hash", sa.String(length=64), nullable=False, unique=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_workspace_invitations_workspace_id", "workspace_invitations", ["workspace_id"])
        op.create_index("ix_workspace_invitations_invited_email", "workspace_invitations", ["invited_email"])
        op.create_index("ix_workspace_invitations_token_hash", "workspace_invitations", ["token_hash"], unique=True)


def downgrade():
    bind = op.get_bind()
    if inspect(bind).has_table("workspace_invitations"):
        op.drop_table("workspace_invitations")
