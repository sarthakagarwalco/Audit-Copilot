"""SQLite database connection management and schema initialization."""

from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator

from .config import DATABASE_PATH


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    """Create a configured SQLite connection with Row factory and foreign keys."""
    target = db_path or DATABASE_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Context manager that commits on success and closes the connection."""
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    """Initialize all SQLite tables if they do not already exist."""
    with db_session(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS vendors (
                vendor_id TEXT PRIMARY KEY,
                vendor_name TEXT NOT NULL,
                category TEXT NOT NULL,
                country TEXT NOT NULL,
                risk_tier TEXT NOT NULL CHECK (risk_tier IN ('Low', 'Medium', 'High')),
                is_approved INTEGER NOT NULL CHECK (is_approved IN (0, 1)),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transactions (
                tx_id TEXT PRIMARY KEY,
                invoice_no TEXT NOT NULL,
                vendor_id TEXT NOT NULL,
                employee_id TEXT NOT NULL,
                department TEXT NOT NULL,
                category TEXT NOT NULL,
                amount REAL NOT NULL,
                tx_timestamp TEXT NOT NULL,
                description TEXT NOT NULL,
                FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id)
            );

            CREATE TABLE IF NOT EXISTS approvals (
                approval_id TEXT PRIMARY KEY,
                tx_id TEXT NOT NULL,
                approver_id TEXT,
                approver_role TEXT,
                status TEXT NOT NULL CHECK (status IN ('Approved', 'Pending', 'Missing')),
                approved_at TEXT,
                FOREIGN KEY (tx_id) REFERENCES transactions(tx_id)
            );

            CREATE TABLE IF NOT EXISTS flagged_anomalies (
                anomaly_id INTEGER PRIMARY KEY AUTOINCREMENT,
                tx_id TEXT NOT NULL,
                rule_type TEXT NOT NULL CHECK (
                    rule_type IN (
                        'DUPLICATE_INVOICE',
                        'THRESHOLD_SPLITTING',
                        'SPEND_OUTLIER',
                        'OFF_HOURS_ENTRY'
                    )
                ),
                severity_score REAL NOT NULL,
                rule_details TEXT NOT NULL,
                review_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (
                    review_status IN ('OPEN', 'APPROVED_FALSE_POSITIVE', 'ESCALATED')
                ),
                reviewer_notes TEXT,
                reviewed_at TEXT,
                FOREIGN KEY (tx_id) REFERENCES transactions(tx_id)
            );

            CREATE TABLE IF NOT EXISTS audit_investigations (
                investigation_id INTEGER PRIMARY KEY AUTOINCREMENT,
                anomaly_id INTEGER NOT NULL UNIQUE,
                risk_level TEXT NOT NULL,
                violated_policy_clause TEXT NOT NULL,
                evidence_summary TEXT NOT NULL,
                recommended_action TEXT NOT NULL,
                tool_trace_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (anomaly_id) REFERENCES flagged_anomalies(anomaly_id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_tx_vendor_amount_ts
                ON transactions(vendor_id, amount, tx_timestamp);
            CREATE INDEX IF NOT EXISTS idx_tx_vendor_emp_ts
                ON transactions(vendor_id, employee_id, tx_timestamp);
            CREATE INDEX IF NOT EXISTS idx_tx_category
                ON transactions(category);
            CREATE INDEX IF NOT EXISTS idx_tx_department
                ON transactions(department);
            CREATE INDEX IF NOT EXISTS idx_approvals_tx
                ON approvals(tx_id);
            CREATE INDEX IF NOT EXISTS idx_anomalies_tx_rule
                ON flagged_anomalies(tx_id, rule_type);
            """
        )
