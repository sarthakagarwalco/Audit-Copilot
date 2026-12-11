from datetime import datetime, timedelta, timezone
from pathlib import Path
import random
import numpy as np

from .database import db_session, init_db

DEPARTMENTS = ["IT", "Marketing", "Operations", "Finance", "HR", "Travel"]

CATEGORIES = [
    "Cloud & SaaS",
    "Hardware & IT Equipment",
    "Digital Advertising",
    "Consulting & Advisory",
    "Facilities & Logistics",
    "Corporate Travel",
    "Staffing & Training",
    "Software Licensing",
]

CATEGORY_AMOUNT_PARAMS = {
    "Cloud & SaaS": (450.0, 2200.0),
    "Hardware & IT Equipment": (300.0, 2600.0),
    "Digital Advertising": (350.0, 2400.0),
    "Consulting & Advisory": (500.0, 2900.0),
    "Facilities & Logistics": (200.0, 1900.0),
    "Corporate Travel": (150.0, 1600.0),
    "Staffing & Training": (250.0, 1800.0),
    "Software Licensing": (180.0, 2100.0),
}

VENDOR_PREFIXES = [
    "Apex", "Vertex", "Northstar", "Cobalt", "Aegis", "Beacon", "Stratos",
    "Meridian", "Kestrel", "Vanguard", "Summit", "BluePeak", "Horizon",
    "Pinnacle", "Harbor", "Keystone", "Solstice", "Ironwood", "Redwood",
    "Silverline", "Clearwater", "Catalyst", "Helios", "Atlas", "Vector",
]

VENDOR_SUFFIXES = [
    "Systems", "Solutions", "Advisory", "Partners", "Technologies",
    "Logistics", "Group", "Global", "Analytics", "Services",
]

COUNTRIES = ["US", "US", "US", "UK", "CA", "DE", "SG", "IE", "NL", "IN"]

DEPT_CATEGORIES = {
    "IT": ["Cloud & SaaS", "Hardware & IT Equipment", "Software Licensing"],
    "Marketing": ["Digital Advertising", "Consulting & Advisory", "Software Licensing"],
    "Operations": ["Facilities & Logistics", "Hardware & IT Equipment", "Consulting & Advisory"],
    "Finance": ["Consulting & Advisory", "Software Licensing", "Staffing & Training"],
    "HR": ["Staffing & Training", "Consulting & Advisory", "Software Licensing"],
    "Travel": ["Corporate Travel", "Facilities & Logistics"],
}

DESCRIPTIONS = {
    "Cloud & SaaS": ["AWS/GCP monthly compute usage", "Enterprise observability subscription", "Cloud data warehouse capacity"],
    "Hardware & IT Equipment": ["Developer workstation refresh", "Network switch & rack accessories", "Conference room AV hardware"],
    "Digital Advertising": ["Q3 programmatic search campaign", "LinkedIn B2B demand generation", "Brand sponsorship media buy"],
    "Consulting & Advisory": ["SOX readiness advisory retainer", "Cybersecurity penetration test", "Process optimization engagement"],
    "Facilities & Logistics": ["Regional office courier & freight", "Data center HVAC maintenance", "Warehouse equipment servicing"],
    "Corporate Travel": ["Client executive summit airfare & hotel", "Regional audit site visit travel", "Annual partner conference lodging"],
    "Staffing & Training": ["Technical leadership workshop", "Compliance certification cohort", "Specialized contract engineering"],
    "Software Licensing": ["Annual enterprise IDE seat renewal", "ERP connector license expansion", "Security endpoint suite renewal"],
}


def _business_timestamp(rng: random.Random, start_dt: datetime, days_span: int) -> datetime:
    while True:
        dt = start_dt + timedelta(days=rng.randint(0, days_span - 1))
        if dt.weekday() < 5:
            return dt.replace(
                hour=rng.randint(8, 18),
                minute=rng.randint(0, 59),
                second=rng.randint(0, 59),
                microsecond=0,
            )


def _benford_like_amount(np_rng: np.random.Generator, low: float, high: float) -> float:
    return round(float(np.exp(np_rng.uniform(np.log(low), np.log(high)))), 2)


def seed_database(db_path: Path | None = None, seed: int = 42) -> dict:
    init_db(db_path)
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)

    now_utc = datetime(2026, 12, 10, 12, 0, 0, tzinfo=timezone.utc)
    start_dt = now_utc - timedelta(days=180)

    vendors = []
    used_names = set()
    for i in range(1, 51):
        vendor_id = f"VND-{1000 + i}"
        while True:
            name = f"{rng.choice(VENDOR_PREFIXES)} {rng.choice(VENDOR_SUFFIXES)}"
            if name not in used_names:
                used_names.add(name)
                break
        category = CATEGORIES[(i - 1) % len(CATEGORIES)]
        if i >= 46:
            risk_tier, is_approved = "High", (0 if i >= 48 else 1)
        elif i >= 36:
            risk_tier, is_approved = "Medium", (1 if i != 44 else 0)
        else:
            risk_tier, is_approved = "Low", 1
        created_at = (start_dt - timedelta(days=rng.randint(30, 720))).strftime("%Y-%m-%dT%H:%M:%SZ")
        vendors.append((vendor_id, name, category, rng.choice(COUNTRIES), risk_tier, is_approved, created_at))

    employees = [f"EMP-{200 + i}" for i in range(1, 46)]

    # Exact anomaly injection quotas so baseline + injected rows total 3,000.
    n_dup = 12
    split_specs = [2] * 7 + [3] * 2
    n_split_tx = sum(split_specs)
    n_outlier = 9
    n_offhours = 12
    n_normal = 3000 - (n_dup + n_split_tx + n_outlier + n_offhours)

    transactions = []
    approvals = []
    tx_counter = 1
    app_counter = 1

    def next_tx_id() -> str:
        nonlocal tx_counter
        val = f"TX-{10000 + tx_counter}"
        tx_counter += 1
        return val

    def next_app_id() -> str:
        nonlocal app_counter
        val = f"APR-{50000 + app_counter}"
        app_counter += 1
        return val

    # Keep normal rows distinct in (vendor, amount), spaced >4 days per (vendor, employee),
    # and bounded under $3,200 so random background noise never collides with the 4 anomaly rules.
    seen_vendor_amounts: set[tuple[str, float]] = set()
    emp_vendor_last_ts: dict[tuple[str, str], list[datetime]] = {}

    for idx in range(n_normal):
        dept = DEPARTMENTS[idx % len(DEPARTMENTS)]
        category = rng.choice(DEPT_CATEGORIES[dept])
        matching_vendors = [v for v in vendors if v[2] == category and v[5] == 1] or [v for v in vendors if v[5] == 1]
        vendor_id = rng.choice(matching_vendors)[0]

        low, high = CATEGORY_AMOUNT_PARAMS[category]
        safe_high = min(high, 3200.0)
        while True:
            amount = _benford_like_amount(np_rng, low, safe_high)
            if (vendor_id, amount) not in seen_vendor_amounts:
                seen_vendor_amounts.add((vendor_id, amount))
                break

        while True:
            emp_id = rng.choice(employees)
            ts = _business_timestamp(rng, start_dt, 175)
            prev_list = emp_vendor_last_ts.get((vendor_id, emp_id), [])
            if all(abs((ts - p).total_seconds()) > 4 * 86400 for p in prev_list):
                emp_vendor_last_ts.setdefault((vendor_id, emp_id), []).append(ts)
                break

        tx_id = next_tx_id()
        ts_str = ts.strftime("%Y-%m-%dT%H:%M:%SZ")
        transactions.append((tx_id, f"INV-{3000 + idx}", vendor_id, emp_id, dept, category, amount, ts_str, rng.choice(DESCRIPTIONS[category])))

        approver_id, approver_role = ("EMP-906", "Manager") if amount < 1500 else ("EMP-901", "Director")
        approved_at = (ts - timedelta(hours=rng.randint(2, 48))).strftime("%Y-%m-%dT%H:%M:%SZ")
        approvals.append((next_app_id(), tx_id, approver_id, approver_role, "Approved", approved_at))

    for orig in rng.sample([t for t in transactions if t[6] >= 600.0], n_dup):
        _, orig_inv, vendor_id, emp_id, dept, category, amount, orig_ts_str, desc = orig
        orig_ts = datetime.strptime(orig_ts_str, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        dup_ts = orig_ts + timedelta(days=rng.randint(1, 5), hours=rng.randint(1, 3))
        if dup_ts.weekday() >= 5:
            dup_ts += timedelta(days=7 - dup_ts.weekday())
        dup_ts = dup_ts.replace(hour=rng.randint(9, 17))
        dup_str = dup_ts.strftime("%Y-%m-%dT%H:%M:%SZ")

        tx_id = next_tx_id()
        dup_inv = f"{orig_inv}A" if rng.random() < 0.7 else f"{orig_inv}-REV"
        transactions.append((tx_id, dup_inv, vendor_id, emp_id, dept, category, amount, dup_str, f"{desc} (re-submitted invoice)"))
        status = rng.choice(["Missing", "Pending", "Approved"])
        approvals.append(
            (next_app_id(), tx_id, "EMP-906", "Manager", "Approved", dup_str)
            if status == "Approved"
            else (next_app_id(), tx_id, None, None, status, None)
        )

    risk_vendors = [v for v in vendors if v[4] in ("Medium", "High")]
    for c_idx, cluster_size in enumerate(split_specs):
        vendor = risk_vendors[c_idx % len(risk_vendors)]
        vendor_id, category = vendor[0], vendor[2]
        dept = DEPARTMENTS[c_idx % len(DEPARTMENTS)]
        emp_id = employees[(c_idx * 3) % len(employees)]
        while True:
            base_ts = _business_timestamp(rng, start_dt + timedelta(days=10), 150)
            if base_ts.weekday() <= 2:
                break
        used_split_amts = set()
        for j in range(cluster_size):
            while True:
                amt = round(rng.uniform(4520.0, 4985.0), 2)
                if amt not in used_split_amts and (vendor_id, amt) not in seen_vendor_amounts:
                    used_split_amts.add(amt)
                    seen_vendor_amounts.add((vendor_id, amt))
                    break
            ts = (base_ts + timedelta(hours=j * rng.randint(6, 18))).replace(hour=rng.randint(9, 17))
            ts_str = ts.strftime("%Y-%m-%dT%H:%M:%SZ")
            tx_id = next_tx_id()
            transactions.append((
                tx_id, f"INV-SP-{8100 + c_idx * 10 + j}", vendor_id, emp_id, dept, category,
                amt, ts_str, f"{rng.choice(DESCRIPTIONS[category])} - Phase {j + 1} milestone",
            ))
            if j == 0:
                approvals.append((next_app_id(), tx_id, "EMP-906", "Manager", "Approved", ts_str))
            else:
                approvals.append((next_app_id(), tx_id, "EMP-901", "Director", rng.choice(["Approved", "Pending"]), ts_str))

    for o_idx in range(n_outlier):
        category = CATEGORIES[o_idx % len(CATEGORIES)]
        dept = next(d for d, cats in DEPT_CATEGORIES.items() if category in cats)
        vendor_id = vendors[49 - (o_idx % 8)][0]
        ts_str = _business_timestamp(rng, start_dt + timedelta(days=5), 165).strftime("%Y-%m-%dT%H:%M:%SZ")
        tx_id = next_tx_id()
        transactions.append((
            tx_id, f"INV-OUT-{9200 + o_idx}", vendor_id, rng.choice(employees), dept, category,
            round(rng.uniform(18500.0, 44000.0), 2), ts_str, f"Urgent unbudgeted {category.lower()} enterprise expansion",
        ))
        approvals.append((next_app_id(), tx_id, None, None, "Missing" if o_idx % 2 == 0 else "Pending", None))

    for h_idx in range(n_offhours):
        dept = DEPARTMENTS[h_idx % len(DEPARTMENTS)]
        category = rng.choice(DEPT_CATEGORIES[dept])
        vendor_id = vendors[40 + (h_idx % 10)][0]
        base_day = start_dt + timedelta(days=rng.randint(15, 165))
        if h_idx % 2 == 0:
            days_to_sat = (5 - base_day.weekday()) % 7
            ts = (base_day + timedelta(days=days_to_sat + (h_idx % 2))).replace(
                hour=rng.randint(10, 20), minute=rng.randint(0, 59), second=0, microsecond=0
            )
        else:
            if base_day.weekday() >= 5:
                base_day -= timedelta(days=2)
            ts = base_day.replace(
                hour=rng.choice([23, 0, 1, 2, 3, 4]), minute=rng.randint(0, 59), second=0, microsecond=0
            )
        tx_id = next_tx_id()
        transactions.append((
            tx_id, f"INV-OH-{7400 + h_idx}", vendor_id, rng.choice(employees), dept, category,
            round(rng.uniform(2100.0, 3350.0), 2), ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
            f"After-hours expedited {category.lower()} settlement",
        ))
        approvals.append((next_app_id(), tx_id, None, None, rng.choice(["Missing", "Pending"]), None))

    assert len(transactions) == 3000, f"Expected 3000 transactions, got {len(transactions)}"

    with db_session(db_path) as conn:
        for table in ("audit_investigations", "flagged_anomalies", "approvals", "transactions", "vendors"):
            conn.execute(f"DELETE FROM {table};")

        conn.executemany(
            "INSERT INTO vendors (vendor_id, vendor_name, category, country, risk_tier, is_approved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            vendors,
        )
        conn.executemany(
            "INSERT INTO transactions (tx_id, invoice_no, vendor_id, employee_id, department, category, amount, tx_timestamp, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            transactions,
        )
        conn.executemany(
            "INSERT INTO approvals (approval_id, tx_id, approver_id, approver_role, status, approved_at) VALUES (?, ?, ?, ?, ?, ?)",
            approvals,
        )

    return {
        "vendors_seeded": len(vendors),
        "transactions_seeded": len(transactions),
        "approvals_seeded": len(approvals),
    }
