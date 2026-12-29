"""Migration 0034 creates the tables and column declared on the passkey models."""
import importlib.util
from pathlib import Path

import pytest
import sqlalchemy as sa

import app.models  # noqa: F401
from app.db import Base

FILE = Path(__file__).resolve().parent.parent / "alembic" / "versions" / "0034_passkeys.py"
TABLES = ("passkeys", "webauthn_challenges")


class Recorder:
    def __init__(self):
        self.added: list[tuple[str, sa.Column]] = []
        self.tables: dict[str, sa.Table] = {}
        self.indexes: list[tuple[str, str, list[str]]] = []
        self.uniques: list[tuple[str, str, list[str]]] = []
        self.dropped: list[tuple[str, ...]] = []

    def add_column(self, table, column, **kw):
        self.added.append((table, column))

    def create_unique_constraint(self, name, table, columns, **kw):
        self.uniques.append((name, table, columns))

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

    def drop_constraint(self, name, table, **kw):
        self.dropped.append(("constraint", name))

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


def test_revision_ids(migration):
    assert migration.revision == "0034"
    assert migration.down_revision == "0033"


@pytest.mark.parametrize("name", TABLES)
def test_upgrade_tables_match_the_models(migration, name):
    migration.upgrade()
    created, model = migration.rec.tables[name], Base.metadata.tables[name]
    assert {c.name for c in created.columns} == {c.name for c in model.columns}
    for column in model.columns:
        assert shape(created.c[column.name]) == shape(column), column.name


def test_upgrade_adds_the_handle_and_index(migration):
    migration.upgrade()
    [(table, column)] = migration.rec.added
    model_column = Base.metadata.tables["users"].c.webauthn_handle
    assert table == "users" and column.name == model_column.name
    assert shape(column) == shape(model_column)
    assert column.nullable is True
    assert migration.rec.uniques == [("uq_users_webauthn_handle", "users", ["webauthn_handle"])]
    assert migration.rec.indexes == [("ix_passkeys_user_id", "passkeys", ["user_id"])]


def test_downgrade_drops_everything(migration):
    migration.downgrade()
    assert migration.rec.dropped == [
        ("table", "webauthn_challenges"),
        ("index", "ix_passkeys_user_id"),
        ("table", "passkeys"),
        ("constraint", "uq_users_webauthn_handle"),
        ("column", "users", "webauthn_handle"),
    ]
