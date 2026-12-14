"""Add Shopify order import metadata."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0007"
down_revision = "20261215_0006"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("orders"):
        columns = {column["name"] for column in inspector.get_columns("orders")}
        if "source" not in columns:
            op.add_column("orders", sa.Column("source", sa.String(30), nullable=False, server_default="manual"))
        if "external_order_id" not in columns:
            op.add_column("orders", sa.Column("external_order_id", sa.String(80), nullable=True))
        indexes = {index["name"] for index in inspect(bind).get_indexes("orders")}
        if "ix_orders_external_order_id" not in indexes:
            op.create_index("ix_orders_external_order_id", "orders", ["workspace_id", "external_order_id"], unique=True)


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("orders"):
        indexes = {index["name"] for index in inspect(bind).get_indexes("orders")}
        if "ix_orders_external_order_id" in indexes:
            op.drop_index("ix_orders_external_order_id", table_name="orders")
        columns = {column["name"] for column in inspect(bind).get_columns("orders")}
        for name in ("external_order_id", "source"):
            if name in columns:
                op.drop_column("orders", name)
