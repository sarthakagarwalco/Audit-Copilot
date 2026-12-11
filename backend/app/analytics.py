"""Deterministic SQL + Pandas anomaly detection engine and Benford's Law calculator."""

from datetime import datetime, timezone
import math
from pathlib import Path
import pandas as pd

from .database import db_session, init_db


def _detect_duplicate_invoices(conn) -> list[tuple[str, str, float, str]]:
    """SQL self-join matching same vendor_id + same amount within 7 days (later entry flagged)."""
    query = """
        SELECT
            t2.tx_id AS tx_id,
            t1.tx_id AS orig_tx_id,
            t1.invoice_no AS orig_invoice_no,
            t2.invoice_no AS dup_invoice_no,
            t2.amount AS amount,
            t1.tx_timestamp AS orig_ts,
            t2.tx_timestamp AS dup_ts,
            ROUND(julianday(t2.tx_timestamp) - julianday(t1.tx_timestamp), 2) AS days_apart
        FROM transactions t1
        JOIN transactions t2
            ON t1.vendor_id = t2.vendor_id
            AND ABS(t1.amount - t2.amount) < 0.01
            AND t1.tx_id != t2.tx_id
            AND (
                t1.tx_timestamp < t2.tx_timestamp
                OR (t1.tx_timestamp = t2.tx_timestamp AND t1.tx_id < t2.tx_id)
            )
            AND julianday(t2.tx_timestamp) - julianday(t1.tx_timestamp) <= 7.0
    """
    rows = conn.execute(query).fetchall()
    seen_tx: set[str] = set()
    findings: list[tuple[str, str, float, str]] = []
    for r in rows:
        tx_id = r["tx_id"]
        if tx_id in seen_tx:
            continue
        seen_tx.add(tx_id)
        severity = min(98.0, 76.0 + min(20.0, float(r["amount"]) / 250.0))
        details = (
            f"Potential duplicate of {r['orig_tx_id']} (Invoice {r['orig_invoice_no']} vs "
            f"{r['dup_invoice_no']}) for ${r['amount']:,.2f} posted {r['days_apart']} days apart."
        )
        findings.append((tx_id, "DUPLICATE_INVOICE", round(severity, 1), details))
    return findings


def _detect_threshold_splitting(df: pd.DataFrame) -> list[tuple[str, str, float, str]]:
    """Group by (vendor_id, employee_id) over rolling 48h windows for $3,500-$4,999 txs summing > $5,000."""
    subset = df[(df["amount"] >= 3500.0) & (df["amount"] <= 4999.99)].copy()
    if subset.empty:
        return []

    subset = subset.sort_values(["vendor_id", "employee_id", "ts"])
    flagged_map: dict[str, tuple[float, str]] = {}

    for (vendor_id, emp_id), grp in subset.groupby(["vendor_id", "employee_id"], sort=False):
        if len(grp) < 2:
            continue
        records = grp.to_dict("records")
        for i, anchor in enumerate(records):
            window_end = anchor["ts"] + pd.Timedelta(hours=48)
            cluster = [r for r in records if anchor["ts"] <= r["ts"] <= window_end]
            if len(cluster) >= 2:
                total_sum = sum(r["amount"] for r in cluster)
                if total_sum > 5000.0:
                    tx_list = ", ".join(r["tx_id"] for r in cluster)
                    severity = min(97.0, 72.0 + len(cluster) * 6.0 + (total_sum - 5000.0) / 1000.0)
                    details = (
                        f"Employee {emp_id} submitted {len(cluster)} transactions ({tx_list}) to "
                        f"vendor {vendor_id} within 48h totaling ${total_sum:,.2f}, each just under $5,000 VP limit."
                    )
                    for r in cluster:
                        prev = flagged_map.get(r["tx_id"])
                        if prev is None or severity > prev[0]:
                            flagged_map[r["tx_id"]] = (round(severity, 1), details)

    return [(tx_id, "THRESHOLD_SPLITTING", sev, desc) for tx_id, (sev, desc) in flagged_map.items()]


def _detect_spend_outliers(df: pd.DataFrame) -> list[tuple[str, str, float, str]]:
    """Pandas category-level mean/std calculation flagging Z-score > 3.5."""
    stats = df.groupby("category")["amount"].agg(["mean", "std"]).reset_index()
    merged = df.merge(stats, on="category", how="left")
    merged["z_score"] = (merged["amount"] - merged["mean"]) / merged["std"].replace(0, float("nan"))
    outliers = merged[merged["z_score"] > 3.5]

    findings: list[tuple[str, str, float, str]] = []
    for _, row in outliers.iterrows():
        z = float(row["z_score"])
        severity = min(99.0, 68.0 + min(30.0, (z - 3.5) * 4.5))
        details = (
            f"Amount ${row['amount']:,.2f} in category '{row['category']}' has Z-score {z:.2f} "
            f"(category mean ${row['mean']:,.2f}, std ${row['std']:,.2f})."
        )
        findings.append((row["tx_id"], "SPEND_OUTLIER", round(severity, 1), details))
    return findings


def _detect_off_hours_entries(df: pd.DataFrame) -> list[tuple[str, str, float, str]]:
    """Flag transactions > $2,000 occurring on Sat/Sun or between 23:00 and 05:00."""
    high_val = df[df["amount"] > 2000.0].copy()
    if high_val.empty:
        return []

    is_weekend = high_val["ts"].dt.day_of_week >= 5
    hour = high_val["ts"].dt.hour
    is_late_night = (hour >= 23) | (hour < 5)
    flagged = high_val[is_weekend | is_late_night]

    findings: list[tuple[str, str, float, str]] = []
    for _, row in flagged.iterrows():
        ts_val = row["ts"]
        reasons = []
        if ts_val.day_of_week >= 5:
            reasons.append(f"weekend ({ts_val.strftime('%A')})")
        if ts_val.hour >= 23 or ts_val.hour < 5:
            reasons.append(f"after-hours ({ts_val.strftime('%H:%M UTC')})")
        reason_str = " & ".join(reasons)
        severity = min(92.0, 62.0 + (float(row["amount"]) - 2000.0) / 250.0 + (8.0 if len(reasons) > 1 else 0.0))
        details = (
            f"High-value posting of ${row['amount']:,.2f} occurred during {reason_str} "
            f"at {row['tx_timestamp']}."
        )
        findings.append((row["tx_id"], "OFF_HOURS_ENTRY", round(severity, 1), details))
    return findings


def run_audit_screen(db_path: Path | None = None) -> dict:
    """Clear/refresh flagged_anomalies using deterministic SQL + Pandas screening rules."""
    init_db(db_path)
    with db_session(db_path) as conn:
        df = pd.read_sql_query(
            """
            SELECT tx_id, invoice_no, vendor_id, employee_id, department, category, amount, tx_timestamp, description
            FROM transactions
            """,
            conn,
        )
        if df.empty:
            conn.execute("DELETE FROM audit_investigations;")
            conn.execute("DELETE FROM flagged_anomalies;")
            return {
                "total_screened": 0,
                "total_flagged": 0,
                "by_rule": {},
                "screened_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            }

        df["ts"] = pd.to_datetime(df["tx_timestamp"], utc=True)

        all_findings = []
        all_findings.extend(_detect_duplicate_invoices(conn))
        all_findings.extend(_detect_threshold_splitting(df))
        all_findings.extend(_detect_spend_outliers(df))
        all_findings.extend(_detect_off_hours_entries(df))

        # Refresh anomalies cleanly (reset autoincrement counter as well)
        conn.execute("DELETE FROM audit_investigations;")
        conn.execute("DELETE FROM flagged_anomalies;")
        conn.execute("DELETE FROM sqlite_sequence WHERE name IN ('flagged_anomalies', 'audit_investigations');")

        conn.executemany(
            """
            INSERT INTO flagged_anomalies (tx_id, rule_type, severity_score, rule_details, review_status)
            VALUES (?, ?, ?, ?, 'OPEN')
            """,
            all_findings,
        )

    by_rule: dict[str, int] = {}
    for _, rule_type, _, _ in all_findings:
        by_rule[rule_type] = by_rule.get(rule_type, 0) + 1

    return {
        "total_screened": len(df),
        "total_flagged": len(all_findings),
        "by_rule": by_rule,
        "screened_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def compute_benfords_law(db_path: Path | None = None) -> list[dict]:
    """Return expected Benford first-digit percentages (1-9) vs. actual transaction amount percentages."""
    with db_session(db_path) as conn:
        rows = conn.execute("SELECT amount FROM transactions WHERE amount > 0").fetchall()

    counts = {d: 0 for d in range(1, 10)}
    total = 0
    for r in rows:
        amt = float(r["amount"])
        # Normalize to first non-zero digit
        s = f"{amt:.6f}".lstrip("0").lstrip(".")
        if s and s[0].isdigit() and s[0] != "0":
            digit = int(s[0])
            counts[digit] += 1
            total += 1

    result = []
    for d in range(1, 10):
        expected_pct = math.log10(1.0 + 1.0 / d) * 100.0
        actual_pct = (counts[d] / total * 100.0) if total > 0 else 0.0
        result.append(
            {
                "digit": str(d),
                "expected_pct": round(expected_pct, 2),
                "actual_pct": round(actual_pct, 2),
                "count": counts[d],
            }
        )
    return result
