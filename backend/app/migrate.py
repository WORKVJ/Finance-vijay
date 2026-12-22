"""Keeps an existing database in step with the models.

New tables are created, and columns added to a model later are added to its
table. Nothing is ever dropped or renamed, so existing data is safe. New
columns must be nullable.
"""

from sqlalchemy import inspect, text

from .database import Base, engine


def upgrade_schema() -> None:
    Base.metadata.create_all(engine)
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            existing = {column["name"] for column in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing:
                    continue
                column_type = column.type.compile(dialect=engine.dialect)
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {column_type}'))
