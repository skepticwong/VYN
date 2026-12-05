from datetime import UTC, datetime


def now() -> datetime:
    """Naive UTC, so SQLite and PostgreSQL store the same thing. Tests patch this."""
    return datetime.now(UTC).replace(tzinfo=None)
