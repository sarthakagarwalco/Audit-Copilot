from pathlib import Path
from fastapi.testclient import TestClient
import httpx
from openai import RateLimitError
import pytest

from app import agent, config, main
from app.analytics import compute_benfords_law, run_audit_screen
from app.rag import PolicyRetriever
from app.seed_data import seed_database


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    test_db = tmp_path / "test_audit.db"
    monkeypatch.setattr(config, "DATABASE_PATH", test_db)
    monkeypatch.setattr(config, "MOCK_LLM", True)
    return test_db


def test_seed_and_screening_rules(isolated_env: Path):
    seed_res = seed_database(db_path=isolated_env)
    assert seed_res == {"vendors_seeded": 50, "transactions_seeded": 3000, "approvals_seeded": 3000}

    screen_res = run_audit_screen(db_path=isolated_env)
    assert screen_res["total_screened"] == 3000
    assert 45 <= screen_res["total_flagged"] <= 65
    assert set(screen_res["by_rule"]) == {
        "DUPLICATE_INVOICE",
        "THRESHOLD_SPLITTING",
        "SPEND_OUTLIER",
        "OFF_HOURS_ENTRY",
    }


def test_benfords_law_distribution(isolated_env: Path):
    seed_database(db_path=isolated_env)
    benford = compute_benfords_law(db_path=isolated_env)
    assert len(benford) == 9
    assert 99.5 <= sum(pt["actual_pct"] for pt in benford) <= 100.5
    assert benford[0]["actual_pct"] > benford[8]["actual_pct"]


def test_policy_rag_retrieval():
    retriever = PolicyRetriever()
    assert len(retriever.sections) >= 10

    assert any("2.2" in h["clause_number"] for h in retriever.search("split billing under 5000 VP threshold 48 hours"))
    assert any("3.1" in h["clause_number"] for h in retriever.search("duplicate invoice within 7 days suffixed"))
    assert any("5.1" in h["clause_number"] for h in retriever.search("weekend Saturday Sunday 23:00 05:00 after-hours"))


def test_mock_agent_investigation_persistence(isolated_env: Path):
    seed_database(db_path=isolated_env)
    run_audit_screen(db_path=isolated_env)

    result = agent.investigate_anomaly(1, db_path=isolated_env)
    assert result["mode"] == "mock"
    assert result["risk_level"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
    assert "Section" in result["violated_policy_clause"]
    assert [t["tool_name"] for t in result["tool_trace"]] == [
        "query_vendor_history",
        "check_approval_record",
        "search_policy_docs",
    ]


def test_dashboard_and_system_status_api(isolated_env: Path):
    with TestClient(main.app) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
        assert client.post("/api/seed").json()["transactions_seeded"] == 3000

        summary = client.get("/api/dashboard/summary").json()
        assert summary["total_transactions"] == 3000
        assert summary["open_exceptions"] == summary["exception_count"]
        assert len(summary["benfords_law"]) == 9

        status = client.get("/api/system/status").json()
        assert status["mock_llm"] is True
        assert status["policy_clauses"] >= 10


def test_investigation_and_review_lifecycle_api(isolated_env: Path):
    with TestClient(main.app) as client:
        client.post("/api/seed")
        split_rows = client.get("/api/anomalies", params={"rule_type": "THRESHOLD_SPLITTING"}).json()
        anomaly_id = split_rows[0]["anomaly_id"]

        inv = client.post(f"/api/anomalies/{anomaly_id}/investigate")
        assert inv.status_code == 200
        assert len(inv.json()["tool_trace"]) == 3
        assert client.get(f"/api/anomalies/{anomaly_id}/investigation").status_code == 200

        escalated = client.patch(
            f"/api/anomalies/{anomaly_id}/review",
            json={"review_status": "ESCALATED", "reviewer_notes": "Escalated in pytest"},
        )
        assert escalated.status_code == 200
        assert escalated.json()["review_status"] == "ESCALATED"

        reopened = client.patch(
            f"/api/anomalies/{anomaly_id}/review",
            json={"review_status": "OPEN", "reviewer_notes": "Re-opened for further validation"},
        )
        assert reopened.status_code == 200
        assert reopened.json()["review_status"] == "OPEN"
        assert reopened.json()["reviewed_at"] is None


def test_policy_endpoint(isolated_env: Path):
    with TestClient(main.app) as client:
        res = client.get("/api/policy")
        assert res.status_code == 200
        assert len(res.json()["sections"]) >= 10


def test_csv_upload_validation_and_ingestion(isolated_env: Path):
    with TestClient(main.app) as client:
        client.post("/api/seed")

        assert client.post("/api/upload-csv", json={"csv_text": "tx_id,amount\nTX-1,100"}).status_code == 400

        bad_ts = "tx_id,invoice_no,vendor_id,employee_id,department,category,amount,tx_timestamp,description\nTX-88003,INV-88003,VND-8801,EMP-881,Legal,Consulting & Advisory,4500.00,not-a-timestamp,Bad date"
        assert client.post("/api/upload-csv", json={"csv_text": bad_ts}).status_code == 400

        bad_amt = "tx_id,invoice_no,vendor_id,employee_id,department,category,amount,tx_timestamp,description\nTX-88004,INV-88004,VND-8801,EMP-881,Legal,Consulting & Advisory,inf,2026-12-08T10:00:00Z,Inf amt"
        assert client.post("/api/upload-csv", json={"csv_text": bad_amt}).status_code == 400

        valid_csv = "\n".join([
            "tx_id,invoice_no,vendor_id,vendor_name,vendor_risk_tier,vendor_is_approved,employee_id,department,category,amount,tx_timestamp,description,approval_status",
            "TX-88001,INV-88001,VND-8801,Test Upload Vendor,High,0,EMP-881,Legal,Consulting & Advisory,4910.00,2026-12-08T10:00:00Z,Split test 1,Missing",
            "TX-88002,INV-88002,VND-8801,Test Upload Vendor,High,0,EMP-881,Legal,Consulting & Advisory,4920.00,2026-12-08T15:00:00Z,Split test 2,Missing",
        ])
        up = client.post("/api/upload-csv", json={"csv_text": valid_csv, "replace_existing": False})
        assert up.status_code == 200
        assert up.json()["transactions_imported"] == 2
        assert up.json()["vendors_created"] == 1
        assert up.json()["screening"]["total_screened"] == 3002

        bom_csv = "\ufeff" + "\n".join([
            "tx_id,invoice_no,vendor_id,vendor_name,vendor_risk_tier,vendor_is_approved,employee_id,department,category,amount,tx_timestamp,description,approval_status",
            "TX-88005,INV-88005,VND-8802,BOM Vendor Corp,High,0,EMP-882,Legal,Consulting & Advisory,2650.00,2026-12-06T23:30:00Z,Weekend BOM upload test,Missing",
        ])
        bom_up = client.post("/api/upload-csv", json={"csv_text": bom_csv, "replace_existing": False})
        assert bom_up.status_code == 200
        assert len(client.get("/api/anomalies", params={"department": "Legal"}).json()) == 3


def test_csv_and_markdown_exports(isolated_env: Path):
    with TestClient(main.app) as client:
        client.post("/api/seed")
        split_rows = client.get("/api/anomalies", params={"rule_type": "THRESHOLD_SPLITTING"}).json()
        target = split_rows[0]

        client.patch(
            f"/api/anomalies/{target['anomaly_id']}/review",
            json={"review_status": "ESCALATED", "reviewer_notes": "Export scope check"},
        )

        r_csv = client.get("/api/export/csv", params={"review_status": "ESCALATED", "search": target["tx_id"]})
        assert r_csv.status_code == 200
        assert "text/csv" in r_csv.headers["content-type"]
        assert target["tx_id"] in r_csv.text

        r_rep = client.get(
            "/api/export/report",
            params={"review_status": "ESCALATED", "rule_type": "THRESHOLD_SPLITTING", "search": target["tx_id"]},
        )
        assert r_rep.status_code == 200
        assert "Export scope check" in r_rep.text
        assert f"Search={target['tx_id']}" in r_rep.text


def test_live_agent_groq_rate_limit_fallback(isolated_env: Path, monkeypatch: pytest.MonkeyPatch):
    seed_database(db_path=isolated_env)
    run_audit_screen(db_path=isolated_env)
    monkeypatch.setattr(config, "MOCK_LLM", False)
    monkeypatch.setattr(config, "LLM_BASE_URL", "https://api.groq.com/openai/v1")
    monkeypatch.setattr(config, "LLM_API_KEY", "test_key")
    monkeypatch.setattr(config, "LLM_MODEL", "openai/gpt-oss-120b")

    attempted = []

    def fake_run_with_model(_client, model_name: str, _anomaly, db_path=None):
        attempted.append(model_name)
        if model_name == "openai/gpt-oss-120b":
            req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
            raise RateLimitError("TPM limit reached", response=httpx.Response(429, request=req), body=None)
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
    assert attempted == ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
    assert result["mode"] == "live"
    assert result["risk_level"] == "HIGH"


def test_api_returns_429_when_rate_limited(isolated_env: Path, monkeypatch: pytest.MonkeyPatch):
    with TestClient(main.app) as client:
        client.post("/api/seed")

        def raise_rate_limit(_anomaly_id: int):
            req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
            raise RateLimitError("TPM limit reached", response=httpx.Response(429, request=req), body=None)

        monkeypatch.setattr(main, "investigate_anomaly", raise_rate_limit)
        res = client.post("/api/anomalies/1/investigate")
        assert res.status_code == 429
        assert "rate limit" in res.json()["detail"].lower()
