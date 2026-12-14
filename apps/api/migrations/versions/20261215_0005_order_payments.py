"""Add Stripe payment metadata to orders."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0005"
down_revision = "20261215_0004"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("orders"):
        columns = {column["name"] for column in inspector.get_columns("orders")}
        if "payment_status" not in columns:
            op.add_column("orders", sa.Column("payment_status", sa.String(20), nullable=False, server_default="unpaid"))
        if "stripe_session_id" not in columns:
            op.add_column("orders", sa.Column("stripe_session_id", sa.String(255), nullable=True))
            op.create_index("ix_orders_stripe_session_id", "orders", ["stripe_session_id"], unique=True)
        if "stripe_checkout_url" not in columns:
            op.add_column("orders", sa.Column("stripe_checkout_url", sa.String(1000), nullable=True))
        if "paid_at" not in columns:
            op.add_column("orders", sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True))
        indexes = {index["name"] for index in inspect(bind).get_indexes("orders")}
        if "ix_orders_payment_status" not in indexes:
            op.create_index("ix_orders_payment_status", "orders", ["payment_status"])


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("orders"):
        indexes = {index["name"] for index in inspector.get_indexes("orders")}
        for name in ("ix_orders_payment_status", "ix_orders_stripe_session_id"):
            if name in indexes:
                op.drop_index(name, table_name="orders")
        columns = {column["name"] for column in inspector.get_columns("orders")}
        for name in ("paid_at", "stripe_checkout_url", "stripe_session_id", "payment_status"):
            if name in columns:
                op.drop_column("orders", name)
