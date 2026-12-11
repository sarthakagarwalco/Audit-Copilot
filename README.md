# AuditCopilot — Agentic Financial Audit & Expense Anomaly Platform

**Live Demo:** [https://audit-copilot-production-2dec005f.up.railway.app](https://audit-copilot-production-2dec005f.up.railway.app/)

Full-stack internal audit workbench combining **deterministic SQL/Pandas anomaly screening** with an **Agentic AI investigation loop** (OpenAI-compatible tool calling + TF-IDF policy RAG) and a **human-in-the-loop React dashboard**.

## Architecture

```mermaid
flowchart LR
    UI["React + Tailwind Dashboard (Recharts / Trace Drawer)"] -->|"REST API (/api/*)"| API["FastAPI Backend"]
    API -->|"SQL + Pandas Screening"| DB[("SQLite Ledger (3,000+ tx)")]
    API -->|"Investigate Anomaly"| AGENT["Agentic Loop (max 5 turns)"]
    AGENT -->|"query_vendor_history"| DB
    AGENT -->|"check_approval_record"| DB
    AGENT -->|"search_policy_docs"| RAG["TF-IDF RAG (corporate_policy.md)"]
    AGENT -->|"Tool Calling / Structured Memo"| LLM["OpenAI-Compatible LLM / MOCK_LLM"]
    AGENT -->|"Persist Trace & Memo"| DB
```

### Core Capabilities
- **Deterministic Screening Engine ([analytics.py](backend/app/analytics.py))**: Zero LLM hallucination on numbers across 4 audit rules + Benford's Law:
  - `DUPLICATE_INVOICE`: SQL self-join matching same vendor + identical amount within 7 days.
  - `THRESHOLD_SPLITTING`: Grouping by `(vendor_id, employee_id)` over rolling 48-hour windows where individual amounts are `$3,500–$4,999` and aggregate spend exceeds `$5,000`.
  - `SPEND_OUTLIER`: Category-level Pandas mean/std calculation flagging `Z-score > 3.5`.
  - `OFF_HOURS_ENTRY`: Transactions `> $2,000` posted on Saturday/Sunday or between `23:00` and `05:00`.
  - `compute_benfords_law()`: First-digit distribution (`1–9`) vs. theoretical Benford curve.
- **Agentic AI Investigator ([agent.py](backend/app/agent.py) & [rag.py](backend/app/rag.py))**:
  - OpenAI-compatible tool-calling loop (up to 5 iterations) with `query_vendor_history`, `check_approval_record`, and `search_policy_docs` (TF-IDF cosine-similarity retriever over [corporate_policy.md](backend/data/corporate_policy.md)).
  - Persists structured JSON audit memos and full tool execution traces to SQLite (`audit_investigations`).
  - Supports `MOCK_LLM=true` for offline execution using real SQL/ERP/RAG tools.
- **Auditor Workbench (`frontend/`)**:
  - KPI Strip, click-to-filter Rule Breakdown bar chart, and Benford's Law composed chart.
  - Searchable, sortable Flagged Exceptions Queue with CSV Upload ingestion, Corporate Policy Viewer modal, and CSV / Markdown Audit Memo export.
  - Slide-over Agent Trace Drawer with structured memo, expandable tool trace timeline, and persistent **Mark False Positive** / **Escalate to Audit Lead** controls.

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (`{"status": "ok"}`) |
| `GET` | `/api/system/status` | Safe runtime configuration summary (`mock_llm`, active model, policy clause count) |
| `POST` | `/api/seed` | Reset and seed 50 vendors, 3,000 transactions, 3,000 approvals, and run screening |
| `POST` | `/api/screen` | Re-run deterministic SQL/Pandas anomaly screening |
| `GET` | `/api/dashboard/summary` | KPIs, rule breakdown, department list, and Benford's Law distribution |
| `GET` | `/api/anomalies` | List flagged anomalies (supports `rule_type`, `review_status`, `department`, `search`) |
| `POST` | `/api/anomalies/{anomaly_id}/investigate` | Run AI Agent tool-calling investigation and save trace + memo |
| `GET` | `/api/anomalies/{anomaly_id}/investigation` | Fetch saved investigation memo and tool trace |
| `PATCH` | `/api/anomalies/{anomaly_id}/review` | Persist auditor decision (`OPEN` / `APPROVED_FALSE_POSITIVE` / `ESCALATED`) and notes |
| `GET` | `/api/policy` | Return parsed numbered sections of `corporate_policy.md` |
| `POST` | `/api/upload-csv` | Ingest custom transaction CSV rows and immediately re-run screening |
| `GET` | `/api/export/csv` | Download filtered anomalies and investigation findings as CSV |
| `GET` | `/api/export/report` | Download formatted Markdown Audit Exception Report (`review_status`, `rule_type`, `department`, `search`) |

## Quick Start

### One-Command Launch (Windows)
Run `start.bat` or `start.ps1` from `audit-copilot/` to set up `.venv`, build `frontend/dist` (if needed), launch FastAPI on port `8000` (serving both UI and API), and open **`http://127.0.0.1:8000/`**:
```powershell
.\start.ps1
```

### Docker Compose
```bash
cd audit-copilot
docker compose up --build
```
Then open **`http://127.0.0.1:8000/`**.

### Cloud Deployment (Railway / Render / Fly.io)
The live production instance runs on **Railway** ([https://audit-copilot-production-2dec005f.up.railway.app](https://audit-copilot-production-2dec005f.up.railway.app/)) using the root [Dockerfile](Dockerfile), edge tracing, and a persistent volume mounted at `/app/storage` (`DATABASE_PATH=/app/storage/audit_copilot.db`).

To deploy your own instance on Railway or Render:
- Set `PORT=8000` (or let the platform inject `$PORT`), `MOCK_LLM=false` (or `true` for offline demo mode)
- `LLM_BASE_URL=https://api.groq.com/openai/v1`
- `LLM_MODEL=openai/gpt-oss-120b`
- `LLM_API_KEY=<your-api-key>`
- `DATABASE_PATH=/app/storage/audit_copilot.db` (if attaching a persistent volume)

### Manual Development Mode
1. **Backend**:
   ```bash
   cd audit-copilot/backend
   .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```
   Configure `backend/.env` (`MOCK_LLM=false`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`) to connect a live OpenAI-compatible LLM (Groq, OpenRouter, or OpenAI).
2. **Frontend** (optional HMR dev server):
   ```bash
   cd audit-copilot/frontend
   npm run dev
   ```

## 2-Minute Demo Walkthrough

1. **Inspect Baseline Telemetry**: Open `http://127.0.0.1:8000/` to review 3,000 screened transactions, the 4-metric KPI strip, Rule Type breakdown, and Benford's Law curve.
2. **Filter & Triage**: Click **Split Billing** in the bar chart or rule pills (or choose **Threshold Splitting** in the Rule Type filter) to focus on split-billing clusters (`$4,500–$4,999` transactions bypassing the `$5,000` VP threshold).
3. **Run Agentic Investigation**: Click **Investigate** on any row to open the slide-over drawer, then click **Run Forensic Investigation**. Inspect the Structured Audit Memo (`RISK`, violated policy clause, evidence summary) and expand the 3-step **Tool Execution Trace** (`query_vendor_history`, `check_approval_record`, `search_policy_docs`).
4. **Human-in-the-Loop Escalation**: Add review notes and click **Escalate to Audit Lead**. Confirm **Escalated** increments immediately and persists across page refresh.
5. **Upload & Export**: Click **Policy Corpus** to browse clauses, test **Import CSV** with **Load Sample Anomaly CSV**, and download the findings via **Export CSV** or **Audit Memo (.md)**.

## Running Tests
```bash
cd audit-copilot/backend
.venv\Scripts\python.exe -m pytest -v
```
