"""Migration 0034 creates the table and column declared on the password reset models."""
import importlib.util
from pathlib import Path

import pytest
import sqlalchemy as sa

import app.models  # noqa: F401
from app.db import Base

FILE = Path(__file__).resolve().parent.parent / "alembic" / "versions" / "0034_password_reset_tokens.py"
TABLE = "password_reset_tokens"
INDEX = "ix_password_reset_tokens_user_id"


class Recorder:
    def __init__(self):
        self.added: list[tuple[str, sa.Column]] = []
        self.tables: dict[str, sa.Table] = {}
        self.indexes: list[tuple[str, str, list[str]]] = []
        self.dropped: list[tuple[str, ...]] = []

    def add_column(self, table, column, **kw):
        self.added.append((table, column))

    def create_table(self, name, *items, **kw):
        metadata = sa.MetaData()
        sa.Table("users", metadata, sa.Column("id", sa.Integer, primary_key=True))
        self.tables[name] = sa.Table(name, metadata, *items)

    def create_index(self, name, table, columns, **kw):
        self.indexes.append((name, table, columns))

    def drop_index(self, name, table_name=None, **kw):
        self.dropped.append(("index", name))

    def drop_table(self, name, **kw):
        self.dropped.append(("table", name))

    def drop_column(self, table, column, **kw):
        self.dropped.append(("column", table, column))


@pytest.fixture
def migration(monkeypatch):
    spec = importlib.util.spec_from_file_location("migration_0034", FILE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    rec = Recorder()
    monkeypatch.setattr(module, "op", rec)
    module.rec = rec
    return module


def shape(column: sa.Column) -> tuple:
    return (
        type(column.type),
        getattr(column.type, "length", None),
        getattr(column.type, "timezone", None),
        column.nullable,
        column.primary_key,
        str(column.server_default.arg) if column.server_default is not None else None,
        {(fk.target_fullname, fk.ondelete) for fk in column.foreign_keys},
    )


def uniques(table: sa.Table) -> set[tuple]:
    return {
        (c.name, tuple(col.name for col in c.columns))
        for c in table.constraints
        if isinstance(c, sa.UniqueConstraint)
    }


def test_revision_ids(migration):
    assert migration.revision == "0034"
    assert migration.down_revision == "0033"


def test_upgrade_table_matches_the_model(migration):
    migration.upgrade()
    created = migration.rec.tables[TABLE]
    model = Base.metadata.tables[TABLE]
    assert {c.name for c in created.columns} == {c.name for c in model.columns}
    for column in model.columns:
        assert shape(created.c[column.name]) == shape(column), column.name
    assert uniques(created) == uniques(model)
    assert shape(model.c.user_id)[-1] == {("users.id", "CASCADE")}
    assert all(model.c[n].type.timezone for n in ("expires_at", "used_at", "created_at"))


def test_upgrade_creates_the_model_index(migration):
    migration.upgrade()
    model_indexes = [
        (i.name, i.table.name, [c.name for c in i.columns])
        for i in Base.metadata.tables[TABLE].indexes
    ]
    assert migration.rec.indexes == model_indexes == [(INDEX, TABLE, ["user_id"])]


def test_upgrade_adds_password_changed_at(migration):
    migration.upgrade()
    [(table, column)] = migration.rec.added
    model_column = Base.metadata.tables["users"].c.password_changed_at
    assert table == "users"
    assert column.name == model_column.name
    assert column.nullable is True and model_column.nullable is True
    assert column.type.timezone is True and model_column.type.timezone is True


def test_downgrade_drops_them(migration):
    migration.downgrade()
    assert migration.rec.dropped == [
        ("index", INDEX),
        ("table", TABLE),
        ("column", "users", "password_changed_at"),
    ]
