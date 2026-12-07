"""Add user corrections and exclusion for imported Gmail messages.

Revision ID: 20261207_0004
Revises: 20261101_0003
Create Date: 2026-12-07
"""

from alembic import op
import sqlalchemy as sa


revision = "20261207_0004"
down_revision = "20261101_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("gmail_messages", sa.Column("company_override", sa.String(length=255), nullable=True))
    op.add_column("gmail_messages", sa.Column("role_override", sa.String(length=255), nullable=True))
    op.add_column("gmail_messages", sa.Column("status_override", sa.String(length=32), nullable=True))
    op.add_column("gmail_messages", sa.Column("excluded_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("gmail_messages", "excluded_at")
    op.drop_column("gmail_messages", "status_override")
    op.drop_column("gmail_messages", "role_override")
    op.drop_column("gmail_messages", "company_override")
