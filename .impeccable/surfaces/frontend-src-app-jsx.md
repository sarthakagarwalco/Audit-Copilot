---
version: 1
slug: "frontend-src-app-jsx"
primary_target: "frontend/src/App.jsx"
related_targets: ["frontend/src/components/KpiStrip.jsx","frontend/src/components/BenfordChart.jsx","frontend/src/components/AnomalyTable.jsx","frontend/src/components/AgentTraceDrawer.jsx","frontend/src/components/PolicyModal.jsx","frontend/src/components/CsvUploadModal.jsx"]
---

# AuditCopilot Workbench — Surface Brief

- **Scope:** Main single-page audit operations surface (`frontend/src/App.jsx` and its telemetry, chart, exception queue, investigation dossier, policy corpus, and CSV import components).
- **Visitor mode:** Operate
- **Audience & job:** Internal auditors and Audit Leads triaging deterministic expense exceptions, verifying evidence chains against vendor history, ERP sign-off logs, and corporate policy clauses, and recording persistent escalation or false-positive determinations.
- **Constraints:** Preserve every REST endpoint contract and existing pytest assertion; maintain live/mock LLM transparency; WCAG AA contrast; zero dark-slate "AI dashboard" visual clichés, kickers, or raw JSON-only investigation walls.

## Direction contract

- **THESIS:** Replace the generic dark-mode AI card dashboard with a light-first institutional audit ledger inspired by Swiss regulatory bulletins and modern treasury clearing desks, where deterministic numbers lead and every AI finding exposes its underlying evidence chain.
- **OWN-WORLD:** Cool archival stone ground (`#F4F5F7`), pure white flat working sheets (`#FFFFFF`) divided by `1px` architectural hairlines (`#DCE1E8`) instead of drop-shadow cards, anchored by a deep Prussian navy top command bar (`#132238`) with restrained royal cobalt focus/action ink (`#1E40AF`), crimson escalation (`#B91C1C`), deep ochre warning (`#B45309`), and forest green clearance (`#047857`); `Public Sans` UI typography with `JetBrains Mono` strictly for IDs, timestamps, and tabular telemetry. Raises integrated from rolled challengers: extreme numeric-vs-metadata scale contrast, hairline seams with spatially isolated destructive reset actions, explicit active-filter clarity, and multi-channel risk encoding.
- **STORY:** The auditor scans portfolio exposure and Benford conformity in one unified ledger band, filters straight to high-priority open exceptions, opens a structured Forensic Dossier showing Vendor KYV, ERP Approval, and Policy RAG matches alongside an optional raw trace, and signs off with certainty.
- **FIRST VIEWPORT:** Deep navy command header (`56px`) with live runtime status and spatially isolated `Reset Seed` safeguard; directly beneath sits a unified 4-column hairline-divided Executive Telemetry Band (no icon boxes), followed by the 12-column analytical split (Rule Breakdown bar chart + Benford's Law curve with dynamic transaction count and deviation readout), anchoring into the Flagged Exceptions Queue with status tabs, search, and paginated dense rows. Signature move: the 3-node Evidence Chain strip & structured Forensic Dossier inside the inspection drawer.
- **FORM:** Candidate 5 — Swiss Archival Audit Ledger & Working-Paper Desk (Light-First Precision Shell), position 5 of 7 grounded candidates, `seed:7003ea29591cb805`.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
