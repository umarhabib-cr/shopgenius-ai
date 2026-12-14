"""Add Shopify inventory item mapping."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0008"
down_revision = "20261215_0007"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("products"):
        columns = {column["name"] for column in inspector.get_columns("products")}
        if "shopify_inventory_item_id" not in columns:
            op.add_column("products", sa.Column("shopify_inventory_item_id", sa.String(80), nullable=True))
        indexes = {index["name"] for index in inspect(bind).get_indexes("products")}
        if "ix_products_shopify_inventory_item_id" not in indexes:
            op.create_index("ix_products_shopify_inventory_item_id", "products", ["shopify_inventory_item_id"])


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("products"):
        indexes = {index["name"] for index in inspect(bind).get_indexes("products")}
        if "ix_products_shopify_inventory_item_id" in indexes:
            op.drop_index("ix_products_shopify_inventory_item_id", table_name="products")
        columns = {column["name"] for column in inspect(bind).get_columns("products")}
        if "shopify_inventory_item_id" in columns:
            op.drop_column("products", "shopify_inventory_item_id")
