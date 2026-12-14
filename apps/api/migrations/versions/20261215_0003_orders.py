"""Add workspace-scoped order management tables."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0003"
down_revision = "20261215_0002"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table("orders"):
        op.create_table(
            "orders",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_number", sa.String(length=40), nullable=False),
            sa.Column("customer_name", sa.String(length=160), nullable=False),
            sa.Column("customer_email", sa.String(length=320), nullable=True),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
            sa.Column("subtotal", sa.Numeric(12, 2), nullable=False),
            sa.Column("notes", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("workspace_id", "order_number", name="uq_workspace_order_number"),
        )
        op.create_index("ix_orders_workspace_id", "orders", ["workspace_id"])
        op.create_index("ix_orders_order_number", "orders", ["order_number"])
        op.create_index("ix_orders_status", "orders", ["status"])
    if not inspector.has_table("order_items"):
        op.create_table(
            "order_items",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("order_id", sa.Integer(), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
            sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id", ondelete="SET NULL"), nullable=True),
            sa.Column("product_name", sa.String(length=160), nullable=False),
            sa.Column("sku", sa.String(length=80), nullable=False),
            sa.Column("quantity", sa.Integer(), nullable=False),
            sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
            sa.Column("line_total", sa.Numeric(12, 2), nullable=False),
        )
        op.create_index("ix_order_items_order_id", "order_items", ["order_id"])


def downgrade():
    bind = op.get_bind()
    if inspect(bind).has_table("order_items"):
        op.drop_table("order_items")
    if inspect(bind).has_table("orders"):
        op.drop_table("orders")
