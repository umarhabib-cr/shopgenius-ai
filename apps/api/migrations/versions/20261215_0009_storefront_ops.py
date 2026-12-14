"""Storefront, persistent support, content, policy and fulfilment features."""
from alembic import op
import sqlalchemy as sa

revision = "20261215_0009_storefront_ops"
down_revision = "20261215_0008"
branch_labels = None
depends_on = None


def upgrade():
    if not sa.inspect(op.get_bind()).has_table("storefront_settings"):
        op.create_table("storefront_settings",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("slug", sa.String(180), nullable=False, unique=True),
            sa.Column("store_name", sa.String(160), nullable=False),
            sa.Column("tagline", sa.String(240), nullable=False, server_default=""),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("logo_url", sa.String(500)),
            sa.Column("currency", sa.String(3), nullable=False, server_default="USD"),
            sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_storefront_settings_workspace_id", "storefront_settings", ["workspace_id"])
        op.create_index("ix_storefront_settings_slug", "storefront_settings", ["slug"])
    
    if not sa.inspect(op.get_bind()).has_table("store_carts"):
        op.create_table("store_carts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("customer_email", sa.String(320)),
            sa.Column("status", sa.String(20), nullable=False, server_default="active"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_store_carts_workspace_id", "store_carts", ["workspace_id"])
        op.create_index("ix_store_carts_token_hash", "store_carts", ["token_hash"])
        op.create_index("ix_store_carts_status", "store_carts", ["status"])
    
    if not sa.inspect(op.get_bind()).has_table("store_cart_items"):
        op.create_table("store_cart_items",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("cart_id", sa.Integer(), sa.ForeignKey("store_carts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id", ondelete="CASCADE"), nullable=False),
            sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
            sa.UniqueConstraint("cart_id", "product_id", name="uq_cart_product"))
        op.create_index("ix_store_cart_items_cart_id", "store_cart_items", ["cart_id"])
        op.create_index("ix_store_cart_items_product_id", "store_cart_items", ["product_id"])
    
    if not sa.inspect(op.get_bind()).has_table("support_conversations"):
        op.create_table("support_conversations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("customer_name", sa.String(160), nullable=False, server_default="Shopper"),
            sa.Column("customer_email", sa.String(320)),
            sa.Column("subject", sa.String(240), nullable=False, server_default="Store support"),
            sa.Column("status", sa.String(20), nullable=False, server_default="open"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_support_conversations_workspace_id", "support_conversations", ["workspace_id"])
        op.create_index("ix_support_conversations_token_hash", "support_conversations", ["token_hash"])
        op.create_index("ix_support_conversations_status", "support_conversations", ["status"])
    
    if not sa.inspect(op.get_bind()).has_table("support_conversation_messages"):
        op.create_table("support_conversation_messages",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("conversation_id", sa.Integer(), sa.ForeignKey("support_conversations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("role", sa.String(20), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_support_conversation_messages_conversation_id", "support_conversation_messages", ["conversation_id"])
    
    if not sa.inspect(op.get_bind()).has_table("content_drafts"):
        op.create_table("content_drafts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id", ondelete="SET NULL")),
            sa.Column("created_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
            sa.Column("title", sa.String(180), nullable=False),
            sa.Column("channel", sa.String(40), nullable=False, server_default="product"),
            sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
            sa.Column("content", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_content_drafts_workspace_id", "content_drafts", ["workspace_id"])
        op.create_index("ix_content_drafts_product_id", "content_drafts", ["product_id"])
        op.create_index("ix_content_drafts_status", "content_drafts", ["status"])
    
    if not sa.inspect(op.get_bind()).has_table("store_policies"):
        op.create_table("store_policies",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("policy_key", sa.String(80), nullable=False),
            sa.Column("title", sa.String(180), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("workspace_id", "policy_key", name="uq_workspace_policy_key"))
        op.create_index("ix_store_policies_workspace_id", "store_policies", ["workspace_id"])
    
    if not sa.inspect(op.get_bind()).has_table("shipments"):
        op.create_table("shipments",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_id", sa.Integer(), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
            sa.Column("carrier", sa.String(80), nullable=False),
            sa.Column("tracking_number", sa.String(180), nullable=False),
            sa.Column("tracking_url", sa.String(1000)),
            sa.Column("status", sa.String(30), nullable=False, server_default="label_created"),
            sa.Column("shipped_at", sa.DateTime(timezone=True)),
            sa.Column("delivered_at", sa.DateTime(timezone=True)),
            sa.Column("last_event", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_shipments_workspace_id", "shipments", ["workspace_id"])
        op.create_index("ix_shipments_order_id", "shipments", ["order_id"])
    
    if not sa.inspect(op.get_bind()).has_table("refund_records"):
        op.create_table("refund_records",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_id", sa.Integer(), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
            sa.Column("stripe_refund_id", sa.String(255), unique=True),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("currency", sa.String(3), nullable=False),
            sa.Column("status", sa.String(30), nullable=False, server_default="pending"),
            sa.Column("reason", sa.String(500), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
        op.create_index("ix_refund_records_workspace_id", "refund_records", ["workspace_id"])
        op.create_index("ix_refund_records_order_id", "refund_records", ["order_id"])
    
    
def downgrade():
    op.drop_table("refund_records")
    op.drop_table("shipments")
    op.drop_table("store_policies")
    op.drop_table("content_drafts")
    op.drop_table("support_conversation_messages")
    op.drop_table("support_conversations")
    op.drop_table("store_cart_items")
    op.drop_table("store_carts")
    op.drop_table("storefront_settings")
