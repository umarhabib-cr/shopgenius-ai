"""Initial ShopGenius schema baseline.

For a new installation this creates all current ORM tables. Existing installations
created by earlier development builds already have most tables; create_all adds
new tables but intentionally does not rewrite existing table definitions.
"""
from alembic import op

from app.models import Base

revision = "20261215_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    Base.metadata.create_all(bind=op.get_bind())


def downgrade():
    Base.metadata.drop_all(bind=op.get_bind())
