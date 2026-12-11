"""Agentic AI investigation loop (live OpenAI-compatible tool-calling + MOCK_LLM fallback)."""

from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import re
from typing import Any
from openai import APIConnectionError, APIStatusError, BadRequestError, OpenAI, RateLimitError

from . import config
from .database import db_session
from .rag import search_policy_docs

logger = logging.getLogger("audit_copilot.agent")

SYSTEM_PROMPT = """You are a Senior Internal Auditor at AuditCopilot.
Investigate the flagged anomaly using all 3 tools before concluding:
1. `query_vendor_history(vendor_id)`
2. `check_approval_record(tx_id)`
3. `search_policy_docs(query)`
Never invent numbers, approvals, or policy clauses; cite only tool results.
When done, reply with ONLY valid JSON:
{"risk_level":"LOW|MEDIUM|HIGH|CRITICAL","violated_policy_clause":"Section X.Y - Title","evidence_summary":"...","recommended_action":"..."}"""

OPENAI_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "query_vendor_history",
            "description": "Lookup vendor approval status, risk tier, 6-month spend, and prior anomalies.",
            "parameters": {
                "type": "object",
                "properties": {
                    "vendor_id": {"type": "string", "description": "Vendor ID (e.g. VND-1042)"}
                },
                "required": ["vendor_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_policy_docs",
            "description": "Search corporate_policy.md for top 3 relevant policy clauses.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Policy topic query"}
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "check_approval_record",
            "description": "Check ERP approval status, approver role, and timestamp for tx_id.",
            "parameters": {
                "type": "object",
                "properties": {
                    "tx_id": {"type": "string", "description": "Transaction ID (e.g. TX-12005)"}
                },
                "required": ["tx_id"],
            },
        },
    },
]


def query_vendor_history(vendor_id: str, db_path: Path | None = None, exclude_anomaly_id: int | None = None) -> dict[str, Any]:
    """Parameterized SQL query returning vendor metadata, 6-month spend stats, and anomaly count."""
    with db_session(db_path) as conn:
        vendor = conn.execute(
            """
            SELECT vendor_id, vendor_name, category, country, risk_tier, is_approved, created_at
            FROM vendors
            WHERE vendor_id = ?
            """,
            (vendor_id,),
        ).fetchone()
        if not vendor:
            return {"error": f"Vendor '{vendor_id}' not found."}

        spend_stats = conn.execute(
            """
            SELECT
                COUNT(*) AS transaction_count,
                COALESCE(SUM(amount), 0.0) AS total_6m_spend,
                COALESCE(AVG(amount), 0.0) AS average_invoice_size
            FROM transactions
            WHERE vendor_id = ?
            """,
            (vendor_id,),
        ).fetchone()

        if exclude_anomaly_id is not None:
            anom_row = conn.execute(
                """
                SELECT COUNT(*) AS other_flagged_anomalies
                FROM flagged_anomalies fa
                JOIN transactions t ON fa.tx_id = t.tx_id
                WHERE t.vendor_id = ? AND fa.anomaly_id != ?
                """,
                (vendor_id, exclude_anomaly_id),
            ).fetchone()
        else:
            anom_row = conn.execute(
                """
                SELECT COUNT(*) AS other_flagged_anomalies
                FROM flagged_anomalies fa
                JOIN transactions t ON fa.tx_id = t.tx_id
                WHERE t.vendor_id = ?
                """,
                (vendor_id,),
            ).fetchone()

    return {
        "vendor_id": vendor["vendor_id"],
        "vendor_name": vendor["vendor_name"],
        "category": vendor["category"],
        "country": vendor["country"],
        "risk_tier": vendor["risk_tier"],
        "is_approved": bool(vendor["is_approved"]),
        "total_6m_spend": round(float(spend_stats["total_6m_spend"]), 2),
        "transaction_count": int(spend_stats["transaction_count"]),
        "average_invoice_size": round(float(spend_stats["average_invoice_size"]), 2),
        "other_flagged_anomalies": int(anom_row["other_flagged_anomalies"]),
    }


def check_approval_record(tx_id: str, db_path: Path | None = None) -> dict[str, Any]:
    """Query the mock ERP approvals table for a given tx_id."""
    with db_session(db_path) as conn:
        row = conn.execute(
            """
            SELECT approval_id, tx_id, approver_id, approver_role, status, approved_at
            FROM approvals
            WHERE tx_id = ?
            """,
            (tx_id,),
        ).fetchone()

    if not row:
        return {
            "tx_id": tx_id,
            "status": "Missing",
            "approver_id": None,
            "approver_role": None,
            "approved_at": None,
            "note": "No ERP approval record exists for this transaction.",
        }

    return {
        "approval_id": row["approval_id"],
        "tx_id": row["tx_id"],
        "status": row["status"],
        "approver_id": row["approver_id"],
        "approver_role": row["approver_role"],
        "approved_at": row["approved_at"],
    }


def _dispatch_tool(
    tool_name: str,
    arguments: dict[str, Any],
    db_path: Path | None = None,
    anomaly_id: int | None = None,
) -> Any:
    if tool_name == "query_vendor_history":
        return query_vendor_history(
            vendor_id=str(arguments.get("vendor_id", "")),
            db_path=db_path,
            exclude_anomaly_id=anomaly_id,
        )
    if tool_name == "search_policy_docs":
        return search_policy_docs(query=str(arguments.get("query", "")), top_k=3)
    if tool_name == "check_approval_record":
        return check_approval_record(tx_id=str(arguments.get("tx_id", "")), db_path=db_path)
    return {"error": f"Unknown tool '{tool_name}'"}


def _fetch_anomaly_context(anomaly_id: int, db_path: Path | None = None) -> dict[str, Any] | None:
    with db_session(db_path) as conn:
        row = conn.execute(
            """
            SELECT
                fa.anomaly_id, fa.tx_id, fa.rule_type, fa.severity_score, fa.rule_details,
                fa.review_status, t.invoice_no, t.vendor_id, t.employee_id, t.department,
                t.category, t.amount, t.tx_timestamp, t.description,
                v.vendor_name, v.risk_tier, v.is_approved
            FROM flagged_anomalies fa
            JOIN transactions t ON fa.tx_id = t.tx_id
            JOIN vendors v ON t.vendor_id = v.vendor_id
            WHERE fa.anomaly_id = ?
            """,
            (anomaly_id,),
        ).fetchone()
    return dict(row) if row else None


def _extract_json_memo(raw_text: str) -> dict[str, str]:
    """Parse structured JSON audit memo from LLM output, stripping optional code fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(0)

    data = json.loads(cleaned)
    raw_risk = str(data.get("risk_level", "HIGH")).upper().strip()
    risk_level = next((lvl for lvl in ("CRITICAL", "HIGH", "MEDIUM", "LOW") if lvl in raw_risk), "HIGH")
    return {
        "risk_level": risk_level,
        "violated_policy_clause": str(data.get("violated_policy_clause", "Section 9.1 - Record Retention, Audit Trail, and Escalation Protocol")),
        "evidence_summary": str(data.get("evidence_summary", "")),
        "recommended_action": str(data.get("recommended_action", "")),
    }


def _run_mock_agent(anomaly: dict[str, Any], db_path: Path | None = None) -> tuple[dict[str, str], list[dict[str, Any]]]:
    """Deterministic offline simulation executing all 3 real backend tools and synthesizing a grounded memo."""
    anomaly_id = int(anomaly["anomaly_id"])
    vendor_id = anomaly["vendor_id"]
    tx_id = anomaly["tx_id"]
    rule_type = anomaly["rule_type"]

    policy_query_map = {
        "DUPLICATE_INVOICE": "duplicate payment invoice controls 7 days suffixed invoice",
        "THRESHOLD_SPLITTING": "anti-split-billing structuring prohibition $5,000 VP approval threshold 48-hour",
        "SPEND_OUTLIER": "category spend limits outlier investigation Z-score 3.5 approval threshold",
        "OFF_HOURS_ENTRY": "weekend after-hours posting policy 23:00 05:00 $2,000 executive approval",
    }
    rag_query = policy_query_map.get(rule_type, rule_type)

    trace: list[dict[str, Any]] = []

    # Step 1: Vendor History SQL Lookup
    vendor_args = {"vendor_id": vendor_id}
    vendor_res = _dispatch_tool("query_vendor_history", vendor_args, db_path=db_path, anomaly_id=anomaly_id)
    trace.append({"step": 1, "tool_name": "query_vendor_history", "arguments": vendor_args, "result": vendor_res})

    # Step 2: Mock ERP Approval Check
    approval_args = {"tx_id": tx_id}
    approval_res = _dispatch_tool("check_approval_record", approval_args, db_path=db_path, anomaly_id=anomaly_id)
    trace.append({"step": 2, "tool_name": "check_approval_record", "arguments": approval_args, "result": approval_res})

    # Step 3: Policy RAG Search
    rag_args = {"query": rag_query}
    rag_res = _dispatch_tool("search_policy_docs", rag_args, db_path=db_path, anomaly_id=anomaly_id)
    trace.append({"step": 3, "tool_name": "search_policy_docs", "arguments": rag_args, "result": rag_res})

    # Ground memo strictly in real tool outputs
    top_clause = rag_res[0]["header"] if rag_res else "Section 9.1 - Record Retention, Audit Trail, and Escalation Protocol"
    approval_status = approval_res.get("status", "Missing")
    approver_role = approval_res.get("approver_role") or "None"
    is_approved_vendor = vendor_res.get("is_approved", True)
    risk_tier = vendor_res.get("risk_tier", "Medium")
    other_anoms = vendor_res.get("other_flagged_anomalies", 0)
    total_6m = vendor_res.get("total_6m_spend", 0.0)
    avg_inv = vendor_res.get("average_invoice_size", 0.0)

    severity = float(anomaly["severity_score"])
    if (not is_approved_vendor or risk_tier == "High") and approval_status in ("Missing", "Pending"):
        risk_level = "CRITICAL"
    elif severity >= 80.0 or approval_status in ("Missing", "Pending") or not is_approved_vendor:
        risk_level = "HIGH"
    elif severity >= 65.0:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    vendor_approval_note = (
        f"approved vendor ({risk_tier} risk)"
        if is_approved_vendor
        else f"UNAPPROVED vendor ({risk_tier} risk)"
    )
    erp_note = (
        f"ERP status '{approval_status}' (approver role: {approver_role})"
        if approval_status == "Approved"
        else f"ERP approval status is '{approval_status}' (no valid sign-off recorded)"
    )

    evidence_summary = (
        f"Transaction {tx_id} (Invoice {anomaly['invoice_no']}) for ${anomaly['amount']:,.2f} to "
        f"{vendor_res.get('vendor_name', vendor_id)} ({vendor_id}) triggered {rule_type} "
        f"(severity {severity:.1f}/100): {anomaly['rule_details']} "
        f"Vendor history shows a {vendor_approval_note} with ${total_6m:,.2f} 6-month spend across "
        f"{vendor_res.get('transaction_count', 0)} transactions (avg ${avg_inv:,.2f}) and "
        f"{other_anoms} other flagged anomalies. {erp_note}."
    )

    action_by_rule = {
        "DUPLICATE_INVOICE": f"Place immediate payment hold on {tx_id} ({anomaly['invoice_no']}), reconcile against vendor statement for {vendor_id}, and recover funds if already disbursed.",
        "THRESHOLD_SPLITTING": f"Escalate {tx_id} and linked cluster transactions by {anomaly['employee_id']} to the Audit Lead and require retroactive VP/CFO Tier 3+ authorization.",
        "SPEND_OUTLIER": f"Escalate ${anomaly['amount']:,.2f} charge ({tx_id}) to Department VP & Finance Controller for budget variance sign-off and vendor contract verification.",
        "OFF_HOURS_ENTRY": f"Freeze settlement on off-hours entry {tx_id}, verify submitter {anomaly['employee_id']} identity/access logs, and obtain executive approval before release.",
    }
    recommended_action = action_by_rule.get(
        rule_type,
        f"Escalate {tx_id} to Audit Lead for manual ledger and policy compliance review.",
    )
    if not is_approved_vendor:
        recommended_action += " Immediately suspend disbursements to unapproved vendor pending KYV onboarding."

    memo = {
        "risk_level": risk_level,
        "violated_policy_clause": top_clause,
        "evidence_summary": evidence_summary,
        "recommended_action": recommended_action,
    }
    return memo, trace


def _compact_tool_result_for_llm(tool_name: str, tool_result: Any) -> str:
    """Keep full tool outputs in trace for UI while compacting RAG snippets for LLM token budgets."""
    if tool_name == "search_policy_docs" and isinstance(tool_result, list):
        compact = [
            {
                "clause_number": item.get("clause_number"),
                "header": item.get("header"),
                "score": item.get("score"),
                "content": (item.get("content") or "")[:450],
            }
            for item in tool_result
        ]
        return json.dumps(compact)
    return json.dumps(tool_result)


def _create_completion(client: OpenAI, kwargs: dict[str, Any]):
    """Invoke chat.completions.create with optional reasoning_effort/response_format fallback."""
    try:
        return client.chat.completions.create(**kwargs)
    except BadRequestError as exc:
        msg = str(exc)
        stripped = dict(kwargs)
        changed = False
        if "reasoning_effort" in stripped and "reasoning_effort" in msg:
            stripped.pop("reasoning_effort", None)
            changed = True
        if "response_format" in stripped and "response_format" in msg:
            stripped.pop("response_format", None)
            changed = True
        if changed:
            return client.chat.completions.create(**stripped)
        raise


def _run_live_agent_with_model(
    client: OpenAI,
    model_name: str,
    anomaly: dict[str, Any],
    db_path: Path | None = None,
) -> tuple[dict[str, str], list[dict[str, Any]]]:
    """Execute tool-calling loop (max 5 iterations) against a specific OpenAI-compatible model."""
    anomaly_id = int(anomaly["anomaly_id"])

    user_prompt = (
        f"Investigate anomaly #{anomaly_id}:\n"
        f"tx_id={anomaly['tx_id']}, invoice={anomaly['invoice_no']}, "
        f"vendor={anomaly['vendor_id']} ({anomaly['vendor_name']}), "
        f"employee={anomaly['employee_id']}, dept={anomaly['department']}, "
        f"category={anomaly['category']}, amount=${anomaly['amount']:,.2f}, "
        f"timestamp={anomaly['tx_timestamp']}\n"
        f"rule={anomaly['rule_type']} (severity {anomaly['severity_score']}/100): {anomaly['rule_details']}\n"
        "Call all three tools and return the JSON audit memo."
    )

    messages: list[dict[str, Any]] = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]

    required_tools = {"query_vendor_history", "check_approval_record", "search_policy_docs"}
    use_low_reasoning = "gpt-oss" in model_name.lower()
    trace: list[dict[str, Any]] = []
    step_num = 1
    final_content: str | None = None

    for _iteration in range(5):
        called_tools = {step["tool_name"] for step in trace}
        all_required_called = required_tools.issubset(called_tools)

        kwargs: dict[str, Any] = {
            "model": model_name,
            "messages": messages,
            "temperature": 0.1,
        }
        if use_low_reasoning:
            kwargs["reasoning_effort"] = "low"
        if not all_required_called:
            kwargs["tools"] = OPENAI_TOOLS
            kwargs["tool_choice"] = "auto"
        else:
            kwargs["response_format"] = {"type": "json_object"}

        try:
            response = _create_completion(client, kwargs)
        except BadRequestError:
            if trace:
                break
            raise

        msg = response.choices[0].message
        tool_calls = getattr(msg, "tool_calls", None) or []

        assistant_msg: dict[str, Any] = {"role": "assistant", "content": msg.content or ""}
        if tool_calls:
            assistant_msg["tool_calls"] = [
                {
                    "id": tc.id,
                    "type": "function",
                    "function": {
                        "name": tc.function.name,
                        "arguments": tc.function.arguments,
                    },
                }
                for tc in tool_calls
            ]
        messages.append(assistant_msg)

        if not tool_calls:
            final_content = msg.content or ""
            break

        for tc in tool_calls:
            fn_name = tc.function.name
            try:
                fn_args = json.loads(tc.function.arguments or "{}")
            except json.JSONDecodeError:
                fn_args = {}

            tool_result = _dispatch_tool(fn_name, fn_args, db_path=db_path, anomaly_id=anomaly_id)
            trace.append(
                {
                    "step": step_num,
                    "tool_name": fn_name,
                    "arguments": fn_args,
                    "result": tool_result,
                }
            )
            step_num += 1
            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": tc.id,
                    "content": _compact_tool_result_for_llm(fn_name, tool_result),
                }
            )

    if final_content is None:
        messages.append(
            {
                "role": "user",
                "content": "Based strictly on the tool outputs above, output ONLY the final JSON audit memo now.",
            }
        )
        synth_kwargs: dict[str, Any] = {
            "model": model_name,
            "messages": messages,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
        }
        if use_low_reasoning:
            synth_kwargs["reasoning_effort"] = "low"
        response = _create_completion(client, synth_kwargs)
        final_content = response.choices[0].message.content or "{}"

    memo = _extract_json_memo(final_content)
    return memo, trace


def _run_live_agent(anomaly: dict[str, Any], db_path: Path | None = None) -> tuple[dict[str, str], list[dict[str, Any]]]:
    """Execute live OpenAI-compatible tool-calling loop with Groq fallback model resilience."""
    if not config.LLM_API_KEY or config.LLM_API_KEY == "your_key_here":
        raise ValueError("LLM_API_KEY is not configured. Set LLM_API_KEY in backend/.env or enable MOCK_LLM=true.")

    client = OpenAI(
        base_url=config.LLM_BASE_URL,
        api_key=config.LLM_API_KEY,
        max_retries=1,
        timeout=30.0,
    )

    candidate_models = [config.LLM_MODEL]
    if "groq.com" in config.LLM_BASE_URL.lower():
        for fallback in ("openai/gpt-oss-20b", "openai/gpt-oss-120b"):
            if fallback not in candidate_models:
                candidate_models.append(fallback)

    last_exc: Exception | None = None
    for idx, model_name in enumerate(candidate_models):
        try:
            return _run_live_agent_with_model(client, model_name, anomaly, db_path=db_path)
        except (RateLimitError, BadRequestError, APIConnectionError, APIStatusError, json.JSONDecodeError) as exc:
            last_exc = exc
            logger.warning("Live agent failed on model %s (%s): %s", model_name, type(exc).__name__, exc)
            if idx < len(candidate_models) - 1:
                continue
            raise

    assert last_exc is not None
    raise last_exc


def investigate_anomaly(anomaly_id: int, db_path: Path | None = None) -> dict[str, Any]:
    """Run the agentic investigation for anomaly_id, persist to audit_investigations, and return result."""
    anomaly = _fetch_anomaly_context(anomaly_id, db_path=db_path)
    if not anomaly:
        raise LookupError(f"Anomaly #{anomaly_id} not found.")

    mode = "mock" if config.MOCK_LLM else "live"
    if config.MOCK_LLM:
        memo, trace = _run_mock_agent(anomaly, db_path=db_path)
    else:
        memo, trace = _run_live_agent(anomaly, db_path=db_path)

    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    trace_json = json.dumps(trace)

    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO audit_investigations (
                anomaly_id, risk_level, violated_policy_clause,
                evidence_summary, recommended_action, tool_trace_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(anomaly_id) DO UPDATE SET
                risk_level = excluded.risk_level,
                violated_policy_clause = excluded.violated_policy_clause,
                evidence_summary = excluded.evidence_summary,
                recommended_action = excluded.recommended_action,
                tool_trace_json = excluded.tool_trace_json,
                created_at = excluded.created_at
            """,
            (
                anomaly_id,
                memo["risk_level"],
                memo["violated_policy_clause"],
                memo["evidence_summary"],
                memo["recommended_action"],
                trace_json,
                created_at,
            ),
        )
        row = conn.execute(
            """
            SELECT investigation_id, anomaly_id, risk_level, violated_policy_clause,
                   evidence_summary, recommended_action, tool_trace_json, created_at
            FROM audit_investigations
            WHERE anomaly_id = ?
            """,
            (anomaly_id,),
        ).fetchone()

    return {
        "investigation_id": row["investigation_id"],
        "anomaly_id": row["anomaly_id"],
        "risk_level": row["risk_level"],
        "violated_policy_clause": row["violated_policy_clause"],
        "evidence_summary": row["evidence_summary"],
        "recommended_action": row["recommended_action"],
        "tool_trace": json.loads(row["tool_trace_json"]),
        "created_at": row["created_at"],
        "mode": mode,
    }
