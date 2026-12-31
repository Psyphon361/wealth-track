"""Migration 0035 adds the monthly contribution column and checks declared on Pf."""
import importlib.util
from pathlib import Path

import pytest
import sqlalchemy as sa

from app.models import Pf

FILE = (
    Path(__file__).resolve().parent.parent
    / "alembic" / "versions" / "0035_pf_monthly_contribution.py"
)

CHECK_NAMES = {
    "ck_pf_holdings_monthly_contribution_positive",
    "ck_pf_holdings_monthly_contribution_kind",
}


class Recorder:
    def __init__(self):
        self.added: list[tuple[str, sa.Column]] = []
        self.checks: dict[str, tuple[str, str]] = {}
        self.drops: list[tuple[str, ...]] = []

    def add_column(self, table, column, **kw):
        self.added.append((table, column))

    def create_check_constraint(self, name, table, condition, **kw):
        self.checks[name] = (table, str(condition))

    def drop_constraint(self, name, table, type_=None, **kw):
        self.drops.append(("constraint", table, name, type_))

    def drop_column(self, table, column, **kw):
        self.drops.append(("column", table, column))


@pytest.fixture
def migration(monkeypatch):
    spec = importlib.util.spec_from_file_location("migration_0035", FILE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    rec = Recorder()
    monkeypatch.setattr(module, "op", rec)
    module.rec = rec
    return module


def test_revision_ids(migration):
    assert migration.revision == "0035"
    assert migration.down_revision == "0034"


def test_upgrade_adds_the_model_column(migration):
    migration.upgrade()
    assert len(migration.rec.added) == 1
    table, column = migration.rec.added[0]
    model_column = Pf.__table__.c.monthly_contribution
    assert table == Pf.__tablename__ == "pf_holdings"
    assert column.name == model_column.name == "monthly_contribution"
    assert isinstance(column.type, sa.Numeric)
    assert isinstance(model_column.type, sa.Numeric)
    assert column.type.precision == model_column.type.precision == 14
    assert column.type.scale == model_column.type.scale == 2
    assert column.nullable is True and model_column.nullable is True


def test_upgrade_creates_the_model_constraints(migration):
    migration.upgrade()
    model_checks = {
        c.name: (Pf.__tablename__, str(c.sqltext))
        for c in Pf.__table__.constraints
        if isinstance(c, sa.CheckConstraint) and c.name in CHECK_NAMES
    }
    assert set(model_checks) == CHECK_NAMES
    assert migration.rec.checks == model_checks


def test_downgrade_drops_constraints_before_column(migration):
    migration.downgrade()
    assert migration.rec.drops == [
        ("constraint", "pf_holdings", "ck_pf_holdings_monthly_contribution_kind", "check"),
        ("constraint", "pf_holdings", "ck_pf_holdings_monthly_contribution_positive", "check"),
        ("column", "pf_holdings", "monthly_contribution"),
    ]
