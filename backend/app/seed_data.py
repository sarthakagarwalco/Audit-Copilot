"""Synthetic dataset & injected anomaly generator for AuditCopilot."""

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

APPROVERS = [
    ("EMP-901", "Director"),
    ("EMP-902", "Director"),
    ("EMP-903", "VP"),
    ("EMP-904", "VP"),
    ("EMP-905", "CFO"),
    ("EMP-906", "Manager"),
]


def _business_timestamp(rng: random.Random, start_dt: datetime, days_span: int) -> datetime:
    """Return a Mon-Fri 08:00-18:59 timestamp so normal entries never collide with off-hours rules."""
    while True:
        day_offset = rng.randint(0, days_span - 1)
        dt = start_dt + timedelta(days=day_offset)
        if dt.weekday() < 5:  # Mon-Fri
            hour = rng.randint(8, 18)
            minute = rng.randint(0, 59)
            second = rng.randint(0, 59)
            return dt.replace(hour=hour, minute=minute, second=second, microsecond=0)


def _benford_like_amount(rng: random.Random, np_rng: np.random.Generator, low: float, high: float) -> float:
    """Sample a log-uniform amount (naturally follows Benford's Law) bounded safely within [low, high]."""
    val = float(np.exp(np_rng.uniform(np.log(low), np.log(high))))
    # Avoid rounding right onto threshold splitting range accidentally
    return round(val, 2)


def seed_database(db_path: Path | None = None, seed: int = 42) -> dict:
    """Clear all tables, seed 50 vendors and 3,000 transactions (including ~51 injected anomalies)."""
    init_db(db_path)
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)

    now_utc = datetime(2026, 12, 10, 12, 0, 0, tzinfo=timezone.utc)
    start_dt = now_utc - timedelta(days=180)  # 6 months window

    # 1. Generate 50 vendors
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
        country = rng.choice(COUNTRIES)
        # Vendors 43..50 are higher risk / some unapproved for rich investigative findings
        if i >= 46:
            risk_tier = "High"
            is_approved = 0 if i >= 48 else 1
        elif i >= 36:
            risk_tier = "Medium"
            is_approved = 1 if i != 44 else 0
        else:
            risk_tier = "Low"
            is_approved = 1
        created_at = (start_dt - timedelta(days=rng.randint(30, 720))).strftime("%Y-%m-%dT%H:%M:%SZ")
        vendors.append((vendor_id, name, category, country, risk_tier, is_approved, created_at))

    employees = [f"EMP-{200 + i}" for i in range(1, 46)]

    # Reserve exact counts so total transactions == 3,000
    # Normal baseline: 2,949
    # Injected duplicates: 12 follow-up invoices (paired with 12 baseline txs)
    # Injected threshold splitting: 8 clusters * 2 tx + 2 clusters * 3 tx = 22 tx -> wait let's do 7 clusters * 2 + 2 clusters * 3 = 20 tx
    # Injected category spend outliers: 9 tx
    # Injected off-hours entries: 12 tx
    # Normal: 3000 - (12 + 20 + 9 + 12) = 2947
    n_dup = 12
    n_split_2 = 7
    n_split_3 = 2
    n_split_tx = n_split_2 * 2 + n_split_3 * 3  # 20
    n_outlier = 9
    n_offhours = 12
    n_normal = 3000 - (n_dup + n_split_tx + n_outlier + n_offhours)  # 2947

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

    # Track used (vendor_id, employee_id, day_bucket) and (vendor_id, amount) for normal tx
    # so normal transactions never collide with duplicate or splitting rules accidentally
    seen_vendor_amounts: set[tuple[str, float]] = set()
    emp_vendor_last_ts: dict[tuple[str, str], list[datetime]] = {}

    # 2. Generate 2,947 normal transactions
    for idx in range(n_normal):
        dept = DEPARTMENTS[idx % len(DEPARTMENTS)]
        category = rng.choice(DEPT_CATEGORIES[dept])
        matching_vendors = [v for v in vendors if v[2] == category and v[5] == 1]
        if not matching_vendors:
            matching_vendors = [v for v in vendors if v[5] == 1]
        vendor = rng.choice(matching_vendors)
        vendor_id = vendor[0]

        low, high = CATEGORY_AMOUNT_PARAMS[category]
        # Keep normal amounts away from $3,500+ to guarantee zero accidental splitting & zero outliers
        safe_high = min(high, 3200.0)
        while True:
            amount = _benford_like_amount(rng, np_rng, low, safe_high)
            if (vendor_id, amount) not in seen_vendor_amounts:
                seen_vendor_amounts.add((vendor_id, amount))
                break

        # Pick employee without another tx to same vendor within 4 days
        while True:
            emp_id = rng.choice(employees)
            ts = _business_timestamp(rng, start_dt, 175)
            prev_list = emp_vendor_last_ts.get((vendor_id, emp_id), [])
            if all(abs((ts - p).total_seconds()) > 4 * 86400 for p in prev_list):
                emp_vendor_last_ts.setdefault((vendor_id, emp_id), []).append(ts)
                break

        tx_id = next_tx_id()
        invoice_no = f"INV-{3000 + idx}"
        desc = rng.choice(DESCRIPTIONS[category])
        ts_str = ts.strftime("%Y-%m-%dT%H:%M:%SZ")
        transactions.append((tx_id, invoice_no, vendor_id, emp_id, dept, category, amount, ts_str, desc))

        # Approval record for normal tx
        approver_id, approver_role = ("EMP-906", "Manager") if amount < 1500 else ("EMP-901", "Director")
        approved_at = (ts - timedelta(hours=rng.randint(2, 48))).strftime("%Y-%m-%dT%H:%M:%SZ")
        approvals.append((next_app_id(), tx_id, approver_id, approver_role, "Approved", approved_at))

    # 3. Inject 12 Duplicate Invoices (based on 12 normal transactions >= $600)
    eligible_originals = [t for t in transactions if t[6] >= 600.0]
    chosen_originals = rng.sample(eligible_originals, n_dup)
    for orig in chosen_originals:
        _, orig_inv, vendor_id, emp_id, dept, category, amount, orig_ts_str, desc = orig
        orig_ts = datetime.strptime(orig_ts_str, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        # 1 to 5 days later, Mon-Fri business hours so only DUPLICATE_INVOICE fires
        dup_ts = orig_ts + timedelta(days=rng.randint(1, 5), hours=rng.randint(1, 3))
        if dup_ts.weekday() >= 5:
            dup_ts += timedelta(days=(7 - dup_ts.weekday()))
        dup_ts = dup_ts.replace(hour=rng.randint(9, 17))
        tx_id = next_tx_id()
        dup_inv = f"{orig_inv}A" if rng.random() < 0.7 else f"{orig_inv}-REV"
        transactions.append((
            tx_id, dup_inv, vendor_id, emp_id, dept, category, amount,
            dup_ts.strftime("%Y-%m-%dT%H:%M:%SZ"), f"{desc} (re-submitted invoice)"
        ))
        status = rng.choice(["Missing", "Pending", "Approved"])
        if status == "Approved":
            approvals.append((next_app_id(), tx_id, "EMP-906", "Manager", "Approved", dup_ts.strftime("%Y-%m-%dT%H:%M:%SZ")))
        else:
            approvals.append((next_app_id(), tx_id, None, None, status, None))

    # 4. Inject Threshold Splitting clusters (7 clusters of 2 + 2 clusters of 3 = 20 transactions)
    # Each tx between $4,500 and $4,999, same vendor_id + employee_id within 48h, distinct amounts
    high_risk_or_med_vendors = [v for v in vendors if v[4] in ("Medium", "High")]
    split_specs = [2] * n_split_2 + [3] * n_split_3
    for c_idx, cluster_size in enumerate(split_specs):
        vendor = high_risk_or_med_vendors[c_idx % len(high_risk_or_med_vendors)]
        vendor_id = vendor[0]
        category = vendor[2]
        dept = DEPARTMENTS[c_idx % len(DEPARTMENTS)]
        emp_id = employees[(c_idx * 3) % len(employees)]
        # Pick a Mon-Wed start date so all +6..+36h stay Mon-Fri business hours
        while True:
            base_ts = _business_timestamp(rng, start_dt + timedelta(days=10), 150)
            if base_ts.weekday() <= 2:  # Mon-Wed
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
            tx_id = next_tx_id()
            inv = f"INV-SP-{8100 + c_idx * 10 + j}"
            desc = f"{rng.choice(DESCRIPTIONS[category])} - Phase {j + 1} milestone"
            transactions.append((
                tx_id, inv, vendor_id, emp_id, dept, category, amt,
                ts.strftime("%Y-%m-%dT%H:%M:%SZ"), desc
            ))
            # Approved only by Manager/Director (bypassing VP $5,000 sign-off) or Pending
            if j == 0:
                approvals.append((next_app_id(), tx_id, "EMP-906", "Manager", "Approved", ts.strftime("%Y-%m-%dT%H:%M:%SZ")))
            else:
                approvals.append((next_app_id(), tx_id, "EMP-901", "Director", rng.choice(["Approved", "Pending"]), ts.strftime("%Y-%m-%dT%H:%M:%SZ")))

    # 5. Inject 9 Category Spend Outliers (Z-score > 3.5, well above category distribution)
    for o_idx in range(n_outlier):
        category = CATEGORIES[o_idx % len(CATEGORIES)]
        dept = next(d for d, cats in DEPT_CATEGORIES.items() if category in cats)
        vendor = vendors[49 - (o_idx % 8)]  # include unapproved / high-risk vendors
        vendor_id = vendor[0]
        emp_id = rng.choice(employees)
        ts = _business_timestamp(rng, start_dt + timedelta(days=5), 165)
        # Amounts $18,500 - $44,000 guarantees Z-score >> 3.5 for all categories
        amt = round(rng.uniform(18500.0, 44000.0), 2)
        tx_id = next_tx_id()
        inv = f"INV-OUT-{9200 + o_idx}"
        desc = f"Urgent unbudgeted {category.lower()} enterprise expansion"
        transactions.append((
            tx_id, inv, vendor_id, emp_id, dept, category, amt,
            ts.strftime("%Y-%m-%dT%H:%M:%SZ"), desc
        ))
        status = "Missing" if o_idx % 2 == 0 else "Pending"
        approvals.append((next_app_id(), tx_id, None, None, status, None))

    # 6. Inject 12 Off-Hours / Weekend Entries (> $2,000 on Sat/Sun or 23:00-05:00)
    for h_idx in range(n_offhours):
        dept = DEPARTMENTS[h_idx % len(DEPARTMENTS)]
        category = rng.choice(DEPT_CATEGORIES[dept])
        vendor = vendors[40 + (h_idx % 10)]
        vendor_id = vendor[0]
        emp_id = rng.choice(employees)
        base_day = start_dt + timedelta(days=rng.randint(15, 165))
        if h_idx % 2 == 0:
            # Weekend entry (Saturday or Sunday)
            days_to_sat = (5 - base_day.weekday()) % 7
            ts = (base_day + timedelta(days=days_to_sat + (h_idx % 2))).replace(
                hour=rng.randint(10, 20), minute=rng.randint(0, 59), second=0, microsecond=0
            )
        else:
            # Late night weekday entry (23:00 - 04:59)
            if base_day.weekday() >= 5:
                base_day -= timedelta(days=2)
            hour = rng.choice([23, 0, 1, 2, 3, 4])
            ts = base_day.replace(hour=hour, minute=rng.randint(0, 59), second=0, microsecond=0)
        # Keep between $2,100 and $3,350 so it only triggers OFF_HOURS_ENTRY (not splitting or outlier)
        amt = round(rng.uniform(2100.0, 3350.0), 2)
        tx_id = next_tx_id()
        inv = f"INV-OH-{7400 + h_idx}"
        desc = f"After-hours expedited {category.lower()} settlement"
        transactions.append((
            tx_id, inv, vendor_id, emp_id, dept, category, amt,
            ts.strftime("%Y-%m-%dT%H:%M:%SZ"), desc
        ))
        status = rng.choice(["Missing", "Pending"])
        approvals.append((next_app_id(), tx_id, None, None, status, None))

    assert len(transactions) == 3000, f"Expected 3000 transactions, got {len(transactions)}"

    with db_session(db_path) as conn:
        conn.execute("DELETE FROM audit_investigations;")
        conn.execute("DELETE FROM flagged_anomalies;")
        conn.execute("DELETE FROM approvals;")
        conn.execute("DELETE FROM transactions;")
        conn.execute("DELETE FROM vendors;")

        conn.executemany(
            """
            INSERT INTO vendors (vendor_id, vendor_name, category, country, risk_tier, is_approved, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            vendors,
        )
        conn.executemany(
            """
            INSERT INTO transactions (tx_id, invoice_no, vendor_id, employee_id, department, category, amount, tx_timestamp, description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            transactions,
        )
        conn.executemany(
            """
            INSERT INTO approvals (approval_id, tx_id, approver_id, approver_role, status, approved_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            approvals,
        )

    return {
        "vendors_seeded": len(vendors),
        "transactions_seeded": len(transactions),
        "approvals_seeded": len(approvals),
    }
