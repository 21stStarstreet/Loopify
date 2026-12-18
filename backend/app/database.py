"""Database engine and session setup.

Uses SQLite for simplicity and zero external setup during the hackathon.
The schema is small and relational enough that swapping SQLALCHEMY_DATABASE_URL
for a Postgres URL later is a one-line change — no model code depends on
SQLite specifically.
"""

import os

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

SQLALCHEMY_DATABASE_URL = os.environ.get("LOOPIFY_DATABASE_URL", "sqlite:///./loopify.db")

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """FastAPI dependency that yields a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
