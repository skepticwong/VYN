import os

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# SQLite is fine for local development. Production should point this at
# PostgreSQL, e.g. postgresql+psycopg://user:pass@host/vyn, because seat holds
# rely on many buyers writing at the same moment.
SQLALCHEMY_DATABASE_URL = os.getenv("VYN_DATABASE_URL", "sqlite:///./app.db")

_connect_args = {"check_same_thread": False} if SQLALCHEMY_DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args=_connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
