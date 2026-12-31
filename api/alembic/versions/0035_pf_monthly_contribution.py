"""Add monthly contributions to EPF and VPF holdings.

Revision ID: 0035
Revises: 0034
Create Date: 2026-12-31
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0035"
down_revision: str | None = "0034"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("pf_holdings", sa.Column("monthly_contribution", sa.Numeric(14, 2), nullable=True))
    op.create_check_constraint(
        "ck_pf_holdings_monthly_contribution_positive",
        "pf_holdings",
        "monthly_contribution IS NULL OR monthly_contribution > 0",
    )
    op.create_check_constraint(
        "ck_pf_holdings_monthly_contribution_kind",
        "pf_holdings",
        "monthly_contribution IS NULL OR kind IN ('epf', 'vpf')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_pf_holdings_monthly_contribution_kind", "pf_holdings", type_="check")
    op.drop_constraint("ck_pf_holdings_monthly_contribution_positive", "pf_holdings", type_="check")
    op.drop_column("pf_holdings", "monthly_contribution")
