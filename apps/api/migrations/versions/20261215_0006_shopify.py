"""Add Shopify store connection and product mapping."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261215_0006"
down_revision = "20261215_0005"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("products"):
        columns = {column["name"] for column in inspector.get_columns("products")}
        if "shopify_product_id" not in columns:
            op.add_column("products", sa.Column("shopify_product_id", sa.String(80), nullable=True))
        if "shopify_variant_id" not in columns:
            op.add_column("products", sa.Column("shopify_variant_id", sa.String(80), nullable=True))
        indexes = {index["name"] for index in inspect(bind).get_indexes("products")}
        if "ix_products_shopify_product_id" not in indexes:
            op.create_index("ix_products_shopify_product_id", "products", ["shopify_product_id"])
        if "ix_products_shopify_variant_id" not in indexes:
            op.create_index("ix_products_shopify_variant_id", "products", ["shopify_variant_id"])
    if not inspector.has_table("shopify_connections"):
        op.create_table(
            "shopify_connections",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("shop_domain", sa.String(255), nullable=False, unique=True),
            sa.Column("access_token_encrypted", sa.Text(), nullable=False),
            sa.Column("scopes", sa.Text(), nullable=False, server_default=""),
            sa.Column("connected_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_shopify_connections_workspace_id", "shopify_connections", ["workspace_id"], unique=True)
        op.create_index("ix_shopify_connections_shop_domain", "shopify_connections", ["shop_domain"], unique=True)
    if not inspector.has_table("shopify_oauth_states"):
        op.create_table(
            "shopify_oauth_states",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("shop_domain", sa.String(255), nullable=False),
            sa.Column("state_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_shopify_oauth_states_workspace_id", "shopify_oauth_states", ["workspace_id"])
        op.create_index("ix_shopify_oauth_states_state_hash", "shopify_oauth_states", ["state_hash"], unique=True)


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    for table in ("shopify_oauth_states", "shopify_connections"):
        if inspector.has_table(table):
            op.drop_table(table)
    if inspector.has_table("products"):
        indexes = {index["name"] for index in inspect(bind).get_indexes("products")}
        for name in ("ix_products_shopify_variant_id", "ix_products_shopify_product_id"):
            if name in indexes:
                op.drop_index(name, table_name="products")
        columns = {column["name"] for column in inspect(bind).get_columns("products")}
        for name in ("shopify_variant_id", "shopify_product_id"):
            if name in columns:
                op.drop_column("products", name)
