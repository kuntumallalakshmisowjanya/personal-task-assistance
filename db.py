import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone


DATABASE_PATH = os.environ.get(
    "DATABASE_PATH", os.path.join(os.path.dirname(__file__), "instance", "tasks.db")
)


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def init_db():
    os.makedirs(os.path.dirname(DATABASE_PATH) or ".", exist_ok=True)
    with connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                priority TEXT NOT NULL DEFAULT 'Medium',
                status TEXT NOT NULL DEFAULT 'pending',
                due_date TEXT,
                category TEXT NOT NULL DEFAULT 'Personal',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                reminder_minutes INTEGER NOT NULL DEFAULT 10,
                google_event_id TEXT,
                status TEXT NOT NULL DEFAULT 'scheduled',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS pending_actions (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                action_type TEXT NOT NULL,
                entity_type TEXT NOT NULL,
                entity_id INTEGER,
                proposed_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS google_credentials (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                credentials_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks(user_id, status);
            CREATE INDEX IF NOT EXISTS idx_events_user_start ON events(user_id, start_time);
            CREATE INDEX IF NOT EXISTS idx_actions_user_status ON pending_actions(user_id, status);
            """
        )
        conn.commit()
    if os.environ.get("SEED_DEMO_DATA", "true").lower() == "true":
        seed_demo_user()


@contextmanager
def connection():
    conn = sqlite3.connect(DATABASE_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
    finally:
        conn.close()


def seed_demo_user():
    from werkzeug.security import generate_password_hash

    with connection() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", ("demo@example.com",)
        ).fetchone()
        if existing:
            return
        now = utc_now()
        cursor = conn.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            ("Alex Morgan", "demo@example.com", generate_password_hash("demo1234"), now),
        )
        user_id = cursor.lastrowid
        tomorrow = (datetime.now().astimezone() + timedelta(days=1)).date().isoformat()
        conn.executemany(
            """INSERT INTO tasks
               (user_id, title, description, priority, status, due_date, category, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (user_id, "Review product roadmap", "Align Q3 milestones with the team.", "High", "pending", tomorrow, "Work", now, now),
                (user_id, "Read 20 pages", "Continue reading before bed.", "Low", "pending", None, "Personal", now, now),
                (user_id, "Send design feedback", "Share notes on the new dashboard.", "Medium", "completed", None, "Work", now, now),
            ],
        )
        conn.commit()


def row_dict(row):
    return dict(row) if row is not None else None


def json_dump(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False)
