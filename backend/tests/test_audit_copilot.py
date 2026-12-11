"""Comprehensive pytest suite for AuditCopilot backend, analytics, RAG, agent, and API."""

from pathlib import Path
from fastapi.testclient import TestClient
import pytest

from app import agent, config, main
from app.analytics import compute_benfords_law, run_audit_screen
from app.rag import PolicyRetriever
from app.seed_data import seed_database


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Redirect DATABASE_PATH to an isolated temp SQLite file and force MOCK_LLM=True for offline tests."""
    test_db = tmp_path / "test_audit.db"
    monkeypatch.setattr(config, "DATABASE_PATH", test_db)
    monkeypatch.setattr(config, "MOCK_LLM", True)
    return test_db


def test_seed_and_deterministic_screening(isolated_env: Path):
    seed_res = seed_database(db_path=isolated_env)
    assert seed_res["vendors_seeded"] == 50
    assert seed_res["transactions_seeded"] == 3000
    assert seed_res["approvals_seeded"] == 3000

    screen_res = run_audit_screen(db_path=isolated_env)
    assert screen_res["total_screened"] == 3000
    assert 45 <= screen_res["total_flagged"] <= 65
    assert set(screen_res["by_rule"].keys()) == {
        "DUPLICATE_INVOICE",
        "THRESHOLD_SPLITTING",
        "SPEND_OUTLIER",
        "OFF_HOURS_ENTRY",
    }

    benford = compute_benfords_law(db_path=isolated_env)
    assert len(benford) == 9
    total_pct = sum(item["actual_pct"] for item in benford)
    assert 99.5 <= total_pct <= 100.5
    assert benford[0]["actual_pct"] > benford[8]["actual_pct"]


def test_policy_rag_retrieval():
    retriever = PolicyRetriever()
    assert len(retriever.sections) >= 10

    split_hits = retriever.search("split billing under 5000 VP threshold 48 hours", top_k=3)
    assert len(split_hits) == 3
    assert any("2.2" in hit["clause_number"] for hit in split_hits)

    dup_hits = retriever.search("duplicate invoice within 7 days suffixed", top_k=3)
    assert any("3.1" in hit["clause_number"] for hit in dup_hits)

    off_hits = retriever.search("weekend Saturday Sunday 23:00 05:00 after-hours", top_k=3)
    assert any("5.1" in hit["clause_number"] for hit in off_hits)


def test_mock_agent_investigation_and_persistence(isolated_env: Path):
    seed_database(db_path=isolated_env)
    run_audit_screen(db_path=isolated_env)

    result = agent.investigate_anomaly(1, db_path=isolated_env)
    assert result["mode"] == "mock"
    assert result["risk_level"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
    assert "Section" in result["violated_policy_clause"]
    assert len(result["tool_trace"]) == 3
    assert [t["tool_name"] for t in result["tool_trace"]] == [
        "query_vendor_history",
        "check_approval_record",
        "search_policy_docs",
    ]


def test_api_endpoints_end_to_end(isolated_env: Path):
    with TestClient(main.app) as client:
        assert client.get("/api/health").json() == {"status": "ok"}

        r_seed = client.post("/api/seed")
        assert r_seed.status_code == 200
        assert r_seed.json()["transactions_seeded"] == 3000

        r_sum = client.get("/api/dashboard/summary")
        assert r_sum.status_code == 200
        summary = r_sum.json()
        assert summary["total_transactions"] == 3000
        assert summary["open_exceptions"] == summary["exception_count"]
        assert len(summary["benfords_law"]) == 9

        r_split = client.get("/api/anomalies", params={"rule_type": "THRESHOLD_SPLITTING"})
        assert r_split.status_code == 200
        split_rows = r_split.json()
        assert len(split_rows) >= 10
        first_id = split_rows[0]["anomaly_id"]

        r_inv = client.post(f"/api/anomalies/{first_id}/investigate")
        assert r_inv.status_code == 200
        assert len(r_inv.json()["tool_trace"]) == 3

        r_get_inv = client.get(f"/api/anomalies/{first_id}/investigation")
        assert r_get_inv.status_code == 200
        assert r_get_inv.json()["anomaly_id"] == first_id

        r_rev = client.patch(
            f"/api/anomalies/{first_id}/review",
            json={"review_status": "ESCALATED", "reviewer_notes": "Escalated in pytest"},
        )
        assert r_rev.status_code == 200
        assert r_rev.json()["review_status"] == "ESCALATED"

        # Policy viewer endpoint
        r_pol = client.get("/api/policy")
        assert r_pol.status_code == 200
        assert len(r_pol.json()["sections"]) >= 10

        # Export CSV and Markdown Audit Report
        r_csv = client.get("/api/export/csv", params={"review_status": "ESCALATED"})
        assert r_csv.status_code == 200
        assert "text/csv" in r_csv.headers["content-type"]
        assert split_rows[0]["tx_id"] in r_csv.text

        r_rep = client.get("/api/export/report", params={"review_status": "ESCALATED"})
        assert r_rep.status_code == 200
        assert "AuditCopilot" in r_rep.text
        assert "Escalated in pytest" in r_rep.text

        # CSV Upload validation & ingestion
        r_bad_csv = client.post("/api/upload-csv", json={"csv_text": "tx_id,amount\nTX-1,100"})
        assert r_bad_csv.status_code == 400

        valid_csv = "\n".join(
            [
                "tx_id,invoice_no,vendor_id,vendor_name,vendor_risk_tier,vendor_is_approved,employee_id,department,category,amount,tx_timestamp,description,approval_status",
                "TX-88001,INV-88001,VND-8801,Test Upload Vendor,High,0,EMP-881,Legal,Consulting & Advisory,4910.00,2026-12-08T10:00:00Z,Split test 1,Missing",
                "TX-88002,INV-88002,VND-8801,Test Upload Vendor,High,0,EMP-881,Legal,Consulting & Advisory,4920.00,2026-12-08T15:00:00Z,Split test 2,Missing",
            ]
        )
        r_up = client.post(
            "/api/upload-csv",
            json={"csv_text": valid_csv, "replace_existing": False},
        )
        assert r_up.status_code == 200
        up_data = r_up.json()
        assert up_data["transactions_imported"] == 2
        assert up_data["vendors_created"] == 1
        assert up_data["screening"]["total_screened"] == 3002

        r_legal = client.get("/api/anomalies", params={"department": "Legal"})
        assert r_legal.status_code == 200
        assert len(r_legal.json()) == 2

        # System status endpoint exposes safe config metadata
        r_sys = client.get("/api/system/status")
        assert r_sys.status_code == 200
        sys_data = r_sys.json()
        assert sys_data["mock_llm"] is True
        assert sys_data["policy_clauses"] >= 10
        assert "llm_model" in sys_data

        # Re-open escalated anomaly back to OPEN
        r_reopen = client.patch(
            f"/api/anomalies/{first_id}/review",
            json={"review_status": "OPEN", "reviewer_notes": "Re-opened for further validation"},
        )
        assert r_reopen.status_code == 200
        assert r_reopen.json()["review_status"] == "OPEN"
        assert r_reopen.json()["reviewed_at"] is None

        # Markdown report supports rule_type & department filters
        r_rep_filtered = client.get(
            "/api/export/report",
            params={"review_status": "ALL", "department": "Legal", "rule_type": "THRESHOLD_SPLITTING"},
        )
        assert r_rep_filtered.status_code == 200
        assert "TX-88001" in r_rep_filtered.text

        # CSV upload rejects invalid timestamp and non-finite amount
        bad_ts_csv = "\n".join(
            [
                "tx_id,invoice_no,vendor_id,employee_id,department,category,amount,tx_timestamp,description",
                "TX-88003,INV-88003,VND-8801,EMP-881,Legal,Consulting & Advisory,4500.00,not-a-timestamp,Bad date",
            ]
        )
        assert client.post("/api/upload-csv", json={"csv_text": bad_ts_csv}).status_code == 400

        bad_amt_csv = "\n".join(
            [
                "tx_id,invoice_no,vendor_id,employee_id,department,category,amount,tx_timestamp,description",
                "TX-88004,INV-88004,VND-8801,EMP-881,Legal,Consulting & Advisory,inf,2026-12-08T10:00:00Z,Inf amt",
            ]
        )
        assert client.post("/api/upload-csv", json={"csv_text": bad_amt_csv}).status_code == 400

        # Excel-style UTF-8 BOM CSV upload + search-filtered exports
        bom_csv = "\ufeff" + "\n".join(
            [
                "tx_id,invoice_no,vendor_id,vendor_name,vendor_risk_tier,vendor_is_approved,employee_id,department,category,amount,tx_timestamp,description,approval_status",
                "TX-88005,INV-88005,VND-8802,BOM Vendor Corp,High,0,EMP-882,Legal,Consulting & Advisory,2650.00,2026-12-06T23:30:00Z,Weekend BOM upload test,Missing",
            ]
        )
        r_bom = client.post("/api/upload-csv", json={"csv_text": bom_csv, "replace_existing": False})
        assert r_bom.status_code == 200
        assert r_bom.json()["transactions_imported"] == 1

        r_csv_search = client.get("/api/export/csv", params={"search": "TX-88005"})
        assert r_csv_search.status_code == 200
        assert "TX-88005" in r_csv_search.text
        assert "TX-88001" not in r_csv_search.text

        r_rep_search = client.get("/api/export/report", params={"review_status": "ALL", "search": "BOM Vendor"})
        assert r_rep_search.status_code == 200
        assert "TX-88005" in r_rep_search.text
        assert "Search=BOM Vendor" in r_rep_search.text


def test_live_agent_groq_rate_limit_fallback(isolated_env: Path, monkeypatch: pytest.MonkeyPatch):
    import httpx
    from openai import RateLimitError

    seed_database(db_path=isolated_env)
    run_audit_screen(db_path=isolated_env)
    monkeypatch.setattr(config, "MOCK_LLM", False)
    monkeypatch.setattr(config, "LLM_BASE_URL", "https://api.groq.com/openai/v1")
    monkeypatch.setattr(config, "LLM_API_KEY", "test_key")
    monkeypatch.setattr(config, "LLM_MODEL", "openai/gpt-oss-120b")

    attempted_models: list[str] = []

    def fake_run_with_model(_client, model_name: str, _anomaly, db_path=None):
        attempted_models.append(model_name)
        if model_name == "openai/gpt-oss-120b":
            req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
            resp = httpx.Response(429, request=req)
            raise RateLimitError("TPM limit reached", response=resp, body=None)
        return (
            {
                "risk_level": "HIGH",
                "violated_policy_clause": "Section 6.1 - Category Spend Limits",
                "evidence_summary": "Fallback verified.",
                "recommended_action": "Escalate.",
            },
            [{"step": 1, "tool_name": "query_vendor_history", "arguments": {}, "result": {}}],
        )

    monkeypatch.setattr(agent, "_run_live_agent_with_model", fake_run_with_model)
    result = agent.investigate_anomaly(1, db_path=isolated_env)
    assert attempted_models == ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
    assert result["mode"] == "live"
    assert result["risk_level"] == "HIGH"


def test_api_returns_429_when_rate_limited(isolated_env: Path, monkeypatch: pytest.MonkeyPatch):
    import httpx
    from openai import RateLimitError

    with TestClient(main.app) as client:
        client.post("/api/seed")

        def raise_rate_limit(_anomaly_id: int):
            req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
            resp = httpx.Response(429, request=req)
            raise RateLimitError("TPM limit reached", response=resp, body=None)

        monkeypatch.setattr(main, "investigate_anomaly", raise_rate_limit)
        res = client.post("/api/anomalies/1/investigate")
        assert res.status_code == 429
        assert "rate limit" in res.json()["detail"].lower()
