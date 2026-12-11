"""FastAPI application entry point and REST API routes for AuditCopilot."""

from contextlib import asynccontextmanager
import csv
from datetime import datetime, timezone
import io
import json
import logging
import math
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from openai import RateLimitError
import pandas as pd

from .agent import investigate_anomaly
from .analytics import compute_benfords_law, run_audit_screen
from .config import POLICY_PATH
from .database import db_session, init_db
from .rag import get_retriever
from .schemas import (
    AnomalyItem,
    CsvUploadRequest,
    CsvUploadResponse,
    DashboardSummaryResponse,
    InvestigationResponse,
    PolicyDocumentResponse,
    ReviewUpdateRequest,
    ReviewUpdateResponse,
    ScreenResponse,
    SeedResponse,
    SystemStatusResponse,
)
from .seed_data import DEPARTMENTS, seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure SQLite schema exists and auto-seed on first boot if empty."""
    init_db()
    with db_session() as conn:
        count = conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0]
    if count == 0:
        seed_database()
        run_audit_screen()
    yield


app = FastAPI(
    title="AuditCopilot API",
    description="Agentic Financial Audit & Expense Anomaly Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/system/status", response_model=SystemStatusResponse)
def system_status() -> SystemStatusResponse:
    """Return safe runtime configuration status without leaking credentials."""
    from . import config as app_config

    retriever = get_retriever()
    return SystemStatusResponse(
        mock_llm=app_config.MOCK_LLM,
        llm_model="Deterministic Tool Simulator (MOCK_LLM)" if app_config.MOCK_LLM else app_config.LLM_MODEL,
        policy_clauses=len(retriever.sections),
        database_exists=app_config.DATABASE_PATH.exists(),
    )


@app.post("/api/seed", response_model=SeedResponse)
def seed_and_screen() -> SeedResponse:
    """Seed synthetic vendors/transactions/approvals and run initial deterministic screen."""
    seed_stats = seed_database()
    screen_stats = run_audit_screen()
    return SeedResponse(**seed_stats, screening=screen_stats)


@app.post("/api/screen", response_model=ScreenResponse)
def screen_anomalies() -> ScreenResponse:
    """Re-run deterministic SQL/Pandas anomaly screening."""
    stats = run_audit_screen()
    return ScreenResponse(**stats)


@app.get("/api/dashboard/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary() -> DashboardSummaryResponse:
    """Return KPIs, rule breakdown, and Benford's Law distribution."""
    with db_session() as conn:
        tx_agg = conn.execute(
            "SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0.0) AS total_spend FROM transactions"
        ).fetchone()
        total_tx = int(tx_agg["cnt"])
        total_spend = float(tx_agg["total_spend"])

        flagged_agg = conn.execute(
            """
            SELECT
                COUNT(DISTINCT fa.tx_id) AS distinct_tx_cnt,
                COUNT(*) AS exception_cnt,
                COALESCE(SUM(CASE WHEN fa.review_status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open_cnt,
                COALESCE(SUM(CASE WHEN fa.review_status = 'ESCALATED' THEN 1 ELSE 0 END), 0) AS escalated_cnt,
                COALESCE(SUM(CASE WHEN fa.review_status = 'APPROVED_FALSE_POSITIVE' THEN 1 ELSE 0 END), 0) AS fp_cnt
            FROM flagged_anomalies fa
            """
        ).fetchone()

        flagged_val_row = conn.execute(
            """
            SELECT COALESCE(SUM(t.amount), 0.0) AS flagged_spend
            FROM (SELECT DISTINCT tx_id FROM flagged_anomalies) d
            JOIN transactions t ON d.tx_id = t.tx_id
            """
        ).fetchone()

        rule_rows = conn.execute(
            """
            SELECT
                fa.rule_type,
                COUNT(*) AS cnt,
                COALESCE(SUM(t.amount), 0.0) AS total_amount
            FROM flagged_anomalies fa
            JOIN transactions t ON fa.tx_id = t.tx_id
            GROUP BY fa.rule_type
            ORDER BY cnt DESC
            """
        ).fetchall()

        dept_rows = conn.execute(
            "SELECT DISTINCT department FROM transactions ORDER BY department ASC"
        ).fetchall()
        departments = [r["department"] for r in dept_rows] or DEPARTMENTS

    exception_count = int(flagged_agg["exception_cnt"])
    distinct_flagged_tx = int(flagged_agg["distinct_tx_cnt"])
    exception_rate_pct = round((distinct_flagged_tx / total_tx * 100.0), 2) if total_tx > 0 else 0.0

    by_rule = [
        {
            "rule_type": r["rule_type"],
            "count": int(r["cnt"]),
            "total_amount": round(float(r["total_amount"]), 2),
        }
        for r in rule_rows
    ]

    benford = compute_benfords_law()

    return DashboardSummaryResponse(
        total_spend_audited=round(total_spend, 2),
        total_transactions=total_tx,
        total_flagged_value=round(float(flagged_val_row["flagged_spend"]), 2),
        exception_count=exception_count,
        open_exceptions=int(flagged_agg["open_cnt"]),
        escalated_cases=int(flagged_agg["escalated_cnt"]),
        approved_false_positives=int(flagged_agg["fp_cnt"]),
        exception_rate_pct=exception_rate_pct,
        by_rule_type=by_rule,
        benfords_law=benford,
        departments=departments,
    )


def _query_anomalies(
    rule_type: str | None = None,
    review_status: str | None = None,
    department: str | None = None,
    search: str | None = None,
) -> list[dict]:
    """Shared parameterized query for listing/exporting flagged anomalies with investigation metadata."""
    clauses = []
    params: list[str] = []
    if rule_type and rule_type != "ALL":
        clauses.append("fa.rule_type = ?")
        params.append(rule_type)
    if review_status and review_status != "ALL":
        clauses.append("fa.review_status = ?")
        params.append(review_status)
    if department and department != "ALL":
        clauses.append("t.department = ?")
        params.append(department)
    if search and search.strip():
        escaped = (
            search.strip()
            .lower()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        like = f"%{escaped}%"
        clauses.append(
            """(
                LOWER(fa.tx_id) LIKE ? ESCAPE '\\'
                OR LOWER(t.invoice_no) LIKE ? ESCAPE '\\'
                OR LOWER(v.vendor_name) LIKE ? ESCAPE '\\'
                OR LOWER(t.vendor_id) LIKE ? ESCAPE '\\'
                OR LOWER(t.employee_id) LIKE ? ESCAPE '\\'
                OR LOWER(t.category) LIKE ? ESCAPE '\\'
                OR LOWER(t.department) LIKE ? ESCAPE '\\'
            )"""
        )
        params.extend([like] * 7)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    query = f"""
        SELECT
            fa.anomaly_id,
            fa.tx_id,
            t.invoice_no,
            t.vendor_id,
            v.vendor_name,
            v.risk_tier AS vendor_risk_tier,
            v.is_approved AS vendor_is_approved,
            t.employee_id,
            t.department,
            t.category,
            t.amount,
            t.tx_timestamp,
            t.description,
            fa.rule_type,
            fa.severity_score,
            fa.rule_details,
            fa.review_status,
            fa.reviewer_notes,
            fa.reviewed_at,
            CASE WHEN ai.investigation_id IS NOT NULL THEN 1 ELSE 0 END AS has_investigation,
            ai.risk_level,
            ai.violated_policy_clause,
            ai.evidence_summary,
            ai.recommended_action
        FROM flagged_anomalies fa
        JOIN transactions t ON fa.tx_id = t.tx_id
        JOIN vendors v ON t.vendor_id = v.vendor_id
        LEFT JOIN audit_investigations ai ON fa.anomaly_id = ai.anomaly_id
        {where_sql}
        ORDER BY fa.severity_score DESC, fa.anomaly_id ASC
    """
    with db_session() as conn:
        rows = conn.execute(query, params).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/anomalies", response_model=list[AnomalyItem])
def list_anomalies(
    rule_type: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    department: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> list[AnomalyItem]:
    """List flagged anomalies joined with transaction, vendor, and investigation metadata."""
    rows = _query_anomalies(
        rule_type=rule_type,
        review_status=review_status,
        department=department,
        search=search,
    )
    return [
        AnomalyItem(
            anomaly_id=r["anomaly_id"],
            tx_id=r["tx_id"],
            invoice_no=r["invoice_no"],
            vendor_id=r["vendor_id"],
            vendor_name=r["vendor_name"],
            vendor_risk_tier=r["vendor_risk_tier"],
            vendor_is_approved=r["vendor_is_approved"],
            employee_id=r["employee_id"],
            department=r["department"],
            category=r["category"],
            amount=round(float(r["amount"]), 2),
            tx_timestamp=r["tx_timestamp"],
            description=r["description"],
            rule_type=r["rule_type"],
            severity_score=round(float(r["severity_score"]), 1),
            rule_details=r["rule_details"],
            review_status=r["review_status"],
            reviewer_notes=r["reviewer_notes"],
            reviewed_at=r["reviewed_at"],
            has_investigation=bool(r["has_investigation"]),
            risk_level=r["risk_level"],
        )
        for r in rows
    ]


@app.post("/api/anomalies/{anomaly_id}/investigate", response_model=InvestigationResponse)
def trigger_investigation(anomaly_id: int) -> InvestigationResponse:
    """Run the AI Agent investigation loop, save trace + memo, and return it."""
    try:
        result = investigate_anomaly(anomaly_id)
        return InvestigationResponse(**result)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RateLimitError as exc:
        logging.getLogger("audit_copilot").warning("Rate limit during investigation #%s: %s", anomaly_id, exc)
        raise HTTPException(
            status_code=429,
            detail="Groq free-tier rate limit reached (8,000 TPM). Please wait 15-20 seconds and retry.",
        ) from exc
    except Exception as exc:
        logging.getLogger("audit_copilot").exception("Agent investigation failed for anomaly #%s", anomaly_id)
        raise HTTPException(status_code=502, detail=f"Agent investigation failed: {exc}") from exc


@app.get("/api/anomalies/{anomaly_id}/investigation", response_model=InvestigationResponse)
def get_investigation(anomaly_id: int) -> InvestigationResponse:
    """Fetch existing saved investigation for an anomaly."""
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT investigation_id, anomaly_id, risk_level, violated_policy_clause,
                   evidence_summary, recommended_action, tool_trace_json, created_at
            FROM audit_investigations
            WHERE anomaly_id = ?
            """,
            (anomaly_id,),
        ).fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"No investigation saved for anomaly #{anomaly_id}.")

    return InvestigationResponse(
        investigation_id=row["investigation_id"],
        anomaly_id=row["anomaly_id"],
        risk_level=row["risk_level"],
        violated_policy_clause=row["violated_policy_clause"],
        evidence_summary=row["evidence_summary"],
        recommended_action=row["recommended_action"],
        tool_trace=json.loads(row["tool_trace_json"]),
        created_at=row["created_at"],
        mode="saved",
    )


@app.patch("/api/anomalies/{anomaly_id}/review", response_model=ReviewUpdateResponse)
def review_anomaly(anomaly_id: int, payload: ReviewUpdateRequest) -> ReviewUpdateResponse:
    """Update human-in-the-loop review_status, reviewer_notes, and reviewed_at."""
    reviewed_at = (
        None
        if payload.review_status == "OPEN"
        else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    with db_session() as conn:
        existing = conn.execute(
            "SELECT anomaly_id FROM flagged_anomalies WHERE anomaly_id = ?",
            (anomaly_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail=f"Anomaly #{anomaly_id} not found.")

        conn.execute(
            """
            UPDATE flagged_anomalies
            SET review_status = ?, reviewer_notes = ?, reviewed_at = ?
            WHERE anomaly_id = ?
            """,
            (payload.review_status, payload.reviewer_notes, reviewed_at, anomaly_id),
        )

    return ReviewUpdateResponse(
        anomaly_id=anomaly_id,
        review_status=payload.review_status,
        reviewer_notes=payload.reviewer_notes,
        reviewed_at=reviewed_at,
    )


@app.get("/api/policy", response_model=PolicyDocumentResponse)
def get_policy_document() -> PolicyDocumentResponse:
    """Return parsed numbered sections from corporate_policy.md for the Policy Viewer."""
    retriever = get_retriever()
    return PolicyDocumentResponse(
        filename=POLICY_PATH.name,
        sections=[
            {
                "clause_number": sec.clause_number,
                "header": sec.header,
                "content": sec.content,
            }
            for sec in retriever.sections
        ],
    )


REQUIRED_CSV_COLUMNS = (
    "tx_id",
    "invoice_no",
    "vendor_id",
    "employee_id",
    "department",
    "category",
    "amount",
    "tx_timestamp",
    "description",
)


@app.post("/api/upload-csv", response_model=CsvUploadResponse)
def upload_transactions_csv(payload: CsvUploadRequest) -> CsvUploadResponse:
    """Ingest custom transactions from CSV text, upsert vendors/approvals, and run screening."""
    cleaned_csv = payload.csv_text.lstrip("\ufeff").strip()
    reader = csv.DictReader(io.StringIO(cleaned_csv))
    fieldnames = [f.lstrip("\ufeff").strip() for f in (reader.fieldnames or [])]
    missing_cols = [c for c in REQUIRED_CSV_COLUMNS if c not in fieldnames]
    if missing_cols:
        raise HTTPException(
            status_code=400,
            detail=f"CSV is missing required columns: {', '.join(missing_cols)}",
        )

    parsed_rows = []
    for idx, raw_row in enumerate(reader, start=2):
        row = {k.strip(): (v.strip() if isinstance(v, str) else "") for k, v in raw_row.items() if k}
        if not any(row.values()):
            continue
        for req_col in REQUIRED_CSV_COLUMNS:
            if not row.get(req_col):
                raise HTTPException(
                    status_code=400,
                    detail=f"Row {idx}: missing value for required column '{req_col}'.",
                )
        try:
            amount = round(float(row["amount"]), 2)
            if not math.isfinite(amount) or amount <= 0:
                raise ValueError("must be a finite positive number")
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Row {idx}: invalid amount '{row.get('amount')}' ({exc}).",
            ) from exc

        try:
            pd.to_datetime(row["tx_timestamp"], utc=True)
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Row {idx}: invalid tx_timestamp '{row.get('tx_timestamp')}'. Use ISO-8601 format such as 2026-12-08T10:15:00Z.",
            ) from exc

        parsed_rows.append((row, amount))

    if not parsed_rows:
        raise HTTPException(status_code=400, detail="CSV contains no transaction rows.")

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    vendors_created = 0

    with db_session() as conn:
        if payload.replace_existing:
            conn.execute("DELETE FROM audit_investigations;")
            conn.execute("DELETE FROM flagged_anomalies;")
            conn.execute("DELETE FROM approvals;")
            conn.execute("DELETE FROM transactions;")

        for row, amount in parsed_rows:
            vendor_id = row["vendor_id"]
            existing_vendor = conn.execute(
                "SELECT vendor_id FROM vendors WHERE vendor_id = ?", (vendor_id,)
            ).fetchone()
            if not existing_vendor:
                risk_tier = row.get("vendor_risk_tier") or "Medium"
                if risk_tier not in ("Low", "Medium", "High"):
                    risk_tier = "Medium"
                raw_approved = row.get("vendor_is_approved", "0")
                is_approved = 1 if raw_approved in {"1", "true", "True", "yes"} else 0
                conn.execute(
                    """
                    INSERT INTO vendors (vendor_id, vendor_name, category, country, risk_tier, is_approved, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        vendor_id,
                        row.get("vendor_name") or f"Uploaded Vendor ({vendor_id})",
                        row["category"],
                        "US",
                        risk_tier,
                        is_approved,
                        now_iso,
                    ),
                )
                vendors_created += 1

            conn.execute(
                """
                INSERT OR REPLACE INTO transactions
                    (tx_id, invoice_no, vendor_id, employee_id, department, category, amount, tx_timestamp, description)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    row["tx_id"],
                    row["invoice_no"],
                    vendor_id,
                    row["employee_id"],
                    row["department"],
                    row["category"],
                    amount,
                    row["tx_timestamp"],
                    row["description"],
                ),
            )

            existing_app = conn.execute(
                "SELECT approval_id FROM approvals WHERE tx_id = ?", (row["tx_id"],)
            ).fetchone()
            if not existing_app:
                app_status = row.get("approval_status") or "Missing"
                if app_status not in ("Approved", "Pending", "Missing"):
                    app_status = "Missing"
                conn.execute(
                    """
                    INSERT INTO approvals (approval_id, tx_id, approver_id, approver_role, status, approved_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        f"APR-CSV-{row['tx_id']}",
                        row["tx_id"],
                        row.get("approver_id") or None,
                        row.get("approver_role") or None,
                        app_status,
                        now_iso if app_status == "Approved" else None,
                    ),
                )

    screen_stats = run_audit_screen()
    return CsvUploadResponse(
        transactions_imported=len(parsed_rows),
        vendors_created=vendors_created,
        screening=ScreenResponse(**screen_stats),
    )


@app.get("/api/export/csv")
def export_anomalies_csv(
    rule_type: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    department: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> Response:
    """Export filtered flagged anomalies and AI investigation findings as CSV."""
    rows = _query_anomalies(
        rule_type=rule_type,
        review_status=review_status,
        department=department,
        search=search,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "anomaly_id",
            "tx_id",
            "invoice_no",
            "vendor_id",
            "vendor_name",
            "vendor_risk_tier",
            "vendor_is_approved",
            "employee_id",
            "department",
            "category",
            "amount",
            "tx_timestamp",
            "rule_type",
            "severity_score",
            "review_status",
            "risk_level",
            "violated_policy_clause",
            "evidence_summary",
            "recommended_action",
            "reviewer_notes",
            "reviewed_at",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["anomaly_id"],
                r["tx_id"],
                r["invoice_no"],
                r["vendor_id"],
                r["vendor_name"],
                r["vendor_risk_tier"],
                r["vendor_is_approved"],
                r["employee_id"],
                r["department"],
                r["category"],
                f"{float(r['amount']):.2f}",
                r["tx_timestamp"],
                r["rule_type"],
                f"{float(r['severity_score']):.1f}",
                r["review_status"],
                r["risk_level"] or "",
                r["violated_policy_clause"] or "",
                r["evidence_summary"] or "",
                r["recommended_action"] or "",
                r["reviewer_notes"] or "",
                r["reviewed_at"] or "",
            ]
        )

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="audit_copilot_anomalies.csv"'},
    )


@app.get("/api/export/report")
def export_audit_report(
    review_status: str = Query(default="ESCALATED"),
    rule_type: str | None = Query(default=None),
    department: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> Response:
    """Export a formatted Markdown Audit Memo Report for filtered or escalated anomalies."""
    rows = _query_anomalies(
        rule_type=rule_type,
        review_status=None if review_status == "ALL" else review_status,
        department=department,
        search=search,
    )
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    total_exposure = sum(float(r["amount"]) for r in rows)
    scope_parts = [f"Status={review_status}"]
    if rule_type and rule_type != "ALL":
        scope_parts.append(f"Rule={rule_type}")
    if department and department != "ALL":
        scope_parts.append(f"Department={department}")
    if search and search.strip():
        scope_parts.append(f"Search={search.strip()}")

    lines = [
        "# AuditCopilot — Internal Audit Exception Report",
        "",
        f"- **Generated:** {generated_at}",
        f"- **Filter Scope:** `{' | '.join(scope_parts)}`",
        f"- **Exceptions Included:** {len(rows)}",
        f"- **Total Exposure ($):** ${total_exposure:,.2f}",
        "",
        "---",
        "",
    ]

    if not rows:
        lines.append("_No anomalies matched the requested report scope._")
    else:
        for r in rows:
            lines.extend(
                [
                    f"## Anomaly #{r['anomaly_id']} — {r['tx_id']} ({r['invoice_no']})",
                    f"- **Rule Triggered:** `{r['rule_type']}` (Severity: {float(r['severity_score']):.1f}/100)",
                    f"- **Amount:** ${float(r['amount']):,.2f} | **Department:** {r['department']} ({r['category']})",
                    f"- **Vendor:** {r['vendor_name']} (`{r['vendor_id']}`, Risk: {r['vendor_risk_tier']}, Approved: {'Yes' if r['vendor_is_approved'] else 'No'})",
                    f"- **Employee:** `{r['employee_id']}` | **Timestamp:** `{r['tx_timestamp']}`",
                    f"- **Review Status:** `{r['review_status']}`"
                    + (f" (Reviewed: `{r['reviewed_at']}`)" if r["reviewed_at"] else ""),
                    f"- **Deterministic Finding:** {r['rule_details']}",
                ]
            )
            if r["has_investigation"]:
                lines.extend(
                    [
                        f"- **AI Risk Level:** `{r['risk_level']}`",
                        f"- **Violated Policy Clause:** {r['violated_policy_clause']}",
                        f"- **Evidence Summary:** {r['evidence_summary']}",
                        f"- **Recommended Action:** {r['recommended_action']}",
                    ]
                )
            else:
                lines.append("- **AI Investigation:** _Not yet executed._")
            if r["reviewer_notes"]:
                lines.append(f"- **Auditor Notes:** {r['reviewer_notes']}")
            lines.extend(["", "---", ""])

    return Response(
        content="\n".join(lines),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="audit_copilot_report.md"'},
    )


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="frontend-assets")


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    ico = FRONTEND_DIST / "favicon.ico"
    if ico.is_file():
        return FileResponse(ico)
    return Response(status_code=204)


@app.get("/", include_in_schema=False)
def serve_frontend_root():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {
        "service": "AuditCopilot API",
        "docs": "/docs",
        "frontend_dev": "http://127.0.0.1:5173",
    }


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend_spa(full_path: str):
    if full_path == "api" or full_path.startswith("api/") or full_path in {"docs", "redoc", "openapi.json"}:
        raise HTTPException(status_code=404, detail="Not Found")
    dist_root = FRONTEND_DIST.resolve()
    candidate = (dist_root / full_path).resolve()
    if candidate.is_file() and candidate.is_relative_to(dist_root):
        return FileResponse(candidate)
    index_file = dist_root / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    raise HTTPException(status_code=404, detail="Not Found")
