# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user** `[Inferred from repo & brief]`: Internal Financial Auditors and Audit Leads conducting continuous expense, procurement, and disbursement reviews across corporate departments (IT, Marketing, Operations, Finance, HR, Travel).
- **Secondary user** `[Inferred from repo & brief]`: Finance Controllers or Compliance Reviewers inspecting escalated audit memos, policy violations, and exported CSV/Markdown exception packages.

## Product Purpose

AuditCopilot is a full-stack internal audit workbench that pairs deterministic SQL and Pandas anomaly screening across corporate ledger transactions with an evidence-grounded tool-calling investigation agent and a human-in-the-loop review queue. Success means an auditor can scan baseline ledger telemetry, isolate high-severity exceptions by rule or department, execute or inspect a transparent multi-step tool investigation against vendor history, ERP approval logs, and corporate policy clauses, and record a persistent sign-off (`APPROVED_FALSE_POSITIVE` or `ESCALATED`) without leaving the workbench.

## Positioning

Unlike opaque black-box "AI risk score" dashboards, AuditCopilot strictly separates **deterministic arithmetic** (SQL self-joins, Pandas Z-scores, rolling 48-hour structuring windows, off-hours timestamps, Benford's Law first-digit distributions) from **auditable agent synthesis** (structured JSON memos backed by logged tool executions against real SQLite tables and TF-IDF policy retrieval over `corporate_policy.md`).

## Operating Context

- Desktop-first enterprise audit workstation (`1280px–1440px+` wide primary workspace, responsive down to `390px` mobile viewports) used during focused compliance review sessions.
- Single-origin FastAPI server (`http://127.0.0.1:8000/`) serving both the REST API (`/api/*`) and the built React SPA (`frontend/dist`), with Vite HMR dev proxy on port `5173`.
- Works in both live OpenAI-compatible/Groq LLM mode (`MOCK_LLM=false`) and offline deterministic simulation mode (`MOCK_LLM=true`) executing the same three real backend tools (`query_vendor_history`, `check_approval_record`, `search_policy_docs`).

## Capabilities and Constraints

- **Deterministic screening rules (`backend/app/analytics.py`)**:
  - `DUPLICATE_INVOICE`: same vendor + identical amount within 7 days.
  - `THRESHOLD_SPLITTING`: same `(vendor_id, employee_id)` over rolling 48h windows with individual amounts `$3,500–$4,999.99` summing `> $5,000`.
  - `SPEND_OUTLIER`: category-level Pandas Z-score `> 3.5`.
  - `OFF_HOURS_ENTRY`: transactions `> $2,000` posted Sat/Sun or `23:00–05:00 UTC`.
  - `compute_benfords_law()`: empirical vs. theoretical Benford's Law first-digit curve (digits `1–9`).
- **Agentic investigation & persistence (`backend/app/agent.py`, `rag.py`)**: max 5-iteration OpenAI tool-calling loop persisted in SQLite (`audit_investigations`), yielding `risk_level`, `violated_policy_clause`, `evidence_summary`, `recommended_action`, and `tool_trace`.
- **Workflow actions (`backend/app/main.py`)**: filterable anomaly queue (`rule_type`, `department`, `review_status`), search, sort, custom CSV ingestion (`/api/upload-csv`), policy reference browsing (`/api/policy`), screening refresh (`/api/screen`), synthetic dataset re-seed (`/api/seed`), and CSV / Markdown Audit Memo export (`/api/export/csv`, `/api/export/report`).
- **Constraints**: Preserve all existing REST API contracts and pytest suite (`backend/tests/test_audit_copilot.py`); no invented metrics, fake customer quotes, or broken data bindings; keep production build passing with `npm run build` inside `frontend/`.

## Brand Commitments

- **Product name**: AuditCopilot.
- **Explicit quality bar from user prompt**: Must look genuinely professional, refined, and human-authored — explicitly rejecting generic "AI dashboard" visual tropes (glowing neon dark-slate cards, tinted icon boxes, decorative cyberpunk badges, and filler AI copy).

## Evidence on Hand

- Seeded SQLite ledger (`backend/app/seed_data.py`): 50 vendors, 3,000 transactions across 6 departments and 8 spend categories, 3,000 ERP approval records, and ~53 injected anomalies across all 4 rules.
- Policy corpus (`backend/data/corporate_policy.md`): 10 numbered corporate procurement and expense policy sections (`Section 1.1` through `Section 9.1`).
- Backend test suite (`backend/tests/test_audit_copilot.py`): 4 passing pytest suites covering screening, Benford's Law, TF-IDF RAG retrieval, agent persistence, CSV ingestion, and exports.

## Product Principles

1. **Numbers never hallucinate**: Deterministic SQL/Pandas figures and statistical distributions lead visually and remain verifiable against source records.
2. **Evidence before verdict**: Every investigation conclusion links visibly to vendor history, ERP sign-off status, and exact policy section text.
3. **Calm precision for high-consequence triage**: An auditor reviewing thousands of dollars in exceptions needs scanability, keyboard speed, clear status states, and restraint — never visual theatrics.
4. **Honest provenance**: Surface whether screening/dataset counts reflect seeded defaults or newly uploaded CSV ledgers dynamically.

## Accessibility & Inclusion

- Target WCAG AA contrast (`>= 4.5:1` for body text, `>= 3:1` for UI controls/focus rings).
- Full keyboard navigation for table inspection, drawer/modal dismissal (`Esc`), sort controls, and review actions, without relying on color alone to communicate risk or review state.
