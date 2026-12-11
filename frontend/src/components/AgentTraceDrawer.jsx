import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileSearch,
  Loader2,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  FileText,
  CheckCircle2,
  ShieldAlert,
  Database,
  BookOpen,
  ClipboardCheck,
  RefreshCw,
  RotateCcw,
  Code2,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { getInvestigation, runInvestigation, submitReview } from '../api/client';
import {
  RISK_META,
  RULE_META,
  STATUS_META,
  extractClauseNumber,
  formatCurrency,
  formatTimestamp,
  splitInlineCodeParts,
} from '../utils/auditFormat';

function InlineCodeText({ text }) {
  return splitInlineCodeParts(text).map((part, idx) =>
    part.isCode ? (
      <code
        key={idx}
        className="rounded border border-[#DCE1E8] bg-[#ECEFF3] px-1 py-0.5 font-mono text-xs font-medium text-[#111827]"
      >
        {part.text}
      </code>
    ) : (
      <React.Fragment key={idx}>{part.text}</React.Fragment>
    )
  );
}

const TOOL_LABELS = {
  query_vendor_history: {
    title: 'Vendor Ledger & KYV Lookup',
    icon: Database,
  },
  check_approval_record: {
    title: 'ERP Approval Verification',
    icon: ClipboardCheck,
  },
  search_policy_docs: {
    title: 'Policy Corpus RAG Retrieval',
    icon: BookOpen,
  },
};

function FormattedToolResult({ toolName, result }) {
  if (!result || result.error) {
    return (
      <div className="rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
        {result?.error || 'Tool returned no output.'}
      </div>
    );
  }

  if (toolName === 'query_vendor_history') {
    return (
      <div className="grid grid-cols-2 gap-3 rounded border border-[#DCE1E8] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3">
        <div>
          <span className="text-xs text-[#475569]">Vendor KYV</span>
          <p className="mt-0.5 font-semibold text-[#111827]">
            {result.is_approved ? (
              <span className="text-[#065F46]">Approved ({result.risk_tier} Risk)</span>
            ) : (
              <span className="text-[#991B1B]">Unapproved ({result.risk_tier} Risk)</span>
            )}
          </p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">6-Month Spend</span>
          <p className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
            {formatCurrency(result.total_6m_spend)}
          </p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Avg Invoice</span>
          <p className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
            {formatCurrency(result.average_invoice_size)}
          </p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Transaction Count</span>
          <p className="mt-0.5 font-mono font-medium text-[#111827] tabular-nums">
            {result.transaction_count}
          </p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Other Anomalies</span>
          <p className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
            {result.other_flagged_anomalies}
          </p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Country / Category</span>
          <p className="mt-0.5 text-[#111827]">
            {result.country} · {result.category}
          </p>
        </div>
      </div>
    );
  }

  if (toolName === 'check_approval_record') {
    const status = result.status || 'Missing';
    const statusStyle =
      status === 'Approved'
        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
        : status === 'Pending'
        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
        : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]';

    return (
      <div className="grid grid-cols-2 gap-3 rounded border border-[#DCE1E8] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-4">
        <div>
          <span className="text-xs text-[#475569]">ERP Status</span>
          <div className="mt-1">
            <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${statusStyle}`}>
              {status}
            </span>
          </div>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Approval ID</span>
          <p className="mt-1 font-mono text-[#111827]">{result.approval_id || 'None'}</p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Approver</span>
          <p className="mt-1 text-[#111827]">
            {result.approver_role ? `${result.approver_role} (${result.approver_id})` : 'No sign-off'}
          </p>
        </div>
        <div>
          <span className="text-xs text-[#475569]">Signed At</span>
          <p className="mt-1 font-mono text-xs text-[#111827]">
            {result.approved_at ? formatTimestamp(result.approved_at) : '—'}
          </p>
        </div>
      </div>
    );
  }

  if (toolName === 'search_policy_docs' && Array.isArray(result)) {
    return (
      <div className="space-y-2">
        {result.map((hit, idx) => (
          <div
            key={`${hit.clause_number}-${idx}`}
            className="rounded border border-[#DCE1E8] bg-[#F8FAFC] p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#111827]">{hit.header}</span>
              <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#1E40AF] tabular-nums">
                Score {(Number(hit.score) * 100).toFixed(0)}%
              </span>
            </div>
            <p className="mt-1.5 line-clamp-3 leading-relaxed text-[#475569]">
              <InlineCodeText text={hit.content} />
            </p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <pre className="max-h-56 overflow-auto rounded border border-[#DCE1E8] bg-[#F8FAFC] p-2.5 font-mono text-xs text-[#111827]">
      {JSON.stringify(result, null, 2)}
    </pre>
  );
}

export default function AgentTraceDrawer({
  anomaly,
  hasOverlayOpen = false,
  queuePosition,
  queueTotal,
  onNavigateQueue,
  onOpenPolicyClause,
  onClose,
  onUpdated,
}) {
  const [investigation, setInvestigation] = useState(null);
  const [loadingInv, setLoadingInv] = useState(false);
  const [runningAgent, setRunningAgent] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [expandedSteps, setExpandedSteps] = useState({});
  const [rawJsonSteps, setRawJsonSteps] = useState({});
  const loadedAnomalyIdRef = useRef(null);
  const closeBtnRef = useRef(null);

  const anomalyId = anomaly?.anomaly_id ?? null;
  const hasInvestigationFlag = Boolean(anomaly?.has_investigation);

  useEffect(() => {
    if (!anomalyId) {
      loadedAnomalyIdRef.current = null;
      return;
    }

    const isOpeningFromClosed = loadedAnomalyIdRef.current === null;
    if (loadedAnomalyIdRef.current === anomalyId) {
      return;
    }
    loadedAnomalyIdRef.current = anomalyId;

    setNotes(anomaly.reviewer_notes || '');
    setError('');
    setInvestigation(null);
    setRawJsonSteps({});
    setExpandedSteps({});

    if (isOpeningFromClosed) {
      requestAnimationFrame(() => closeBtnRef.current?.focus());
    }

    if (hasInvestigationFlag) {
      let cancelled = false;
      setLoadingInv(true);
      getInvestigation(anomalyId)
        .then((data) => {
          if (cancelled) return;
          setInvestigation(data);
          const allOpen = {};
          (data.tool_trace || []).forEach((t) => {
            allOpen[t.step] = true;
          });
          setExpandedSteps(allOpen);
        })
        .catch((err) => {
          if (!cancelled && err.status !== 404) {
            setError(err.message);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingInv(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [anomalyId, hasInvestigationFlag, anomaly]);

  const isBusy = runningAgent || savingReview;

  useEffect(() => {
    if (!anomaly || hasOverlayOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !isBusy) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [anomaly, hasOverlayOpen, isBusy, onClose]);

  if (!anomaly) return null;

  const ruleMeta = RULE_META[anomaly.rule_type] || {
    label: anomaly.rule_type,
    badgeCls: 'border-[#CBD3DF] bg-[#F8FAFC] text-[#334155]',
  };
  const statusMeta = STATUS_META[anomaly.review_status] || STATUS_META.OPEN;

  const handleRunAgent = async () => {
    setRunningAgent(true);
    setError('');
    try {
      const data = await runInvestigation(anomaly.anomaly_id);
      setInvestigation(data);
      const nextExpanded = {};
      (data.tool_trace || []).forEach((t) => {
        nextExpanded[t.step] = true;
      });
      setExpandedSteps(nextExpanded);
      onUpdated?.(`Investigation completed for ${anomaly.tx_id} (${data.risk_level} risk).`, {
        has_investigation: true,
        risk_level: data.risk_level,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningAgent(false);
    }
  };

  const handleReview = async (status) => {
    setSavingReview(true);
    setError('');
    try {
      const updated = await submitReview(anomaly.anomaly_id, {
        review_status: status,
        reviewer_notes: notes,
      });
      const label = STATUS_META[status]?.label || status;
      onUpdated?.(`${anomaly.tx_id} updated to ${label}.`, {
        review_status: updated.review_status,
        reviewer_notes: updated.reviewer_notes,
        reviewed_at: updated.reviewed_at,
      });
      if (status !== 'OPEN') {
        onClose();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingReview(false);
    }
  };

  const toggleStep = (step) => {
    setExpandedSteps((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  const toggleRawJson = (step) => {
    setRawJsonSteps((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  // Derive 3-node Evidence Chain Strip values from trace
  const vendorStep = investigation?.tool_trace?.find((t) => t.tool_name === 'query_vendor_history')?.result;
  const erpStep = investigation?.tool_trace?.find((t) => t.tool_name === 'check_approval_record')?.result;
  const policyClauseShort = investigation ? extractClauseNumber(investigation.violated_policy_clause) : null;

  const riskMeta = investigation
    ? RISK_META[investigation.risk_level] || RISK_META.HIGH
    : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#0F172A]/45 transition-opacity"
        onClick={() => !isBusy && onClose()}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Forensic dossier for ${anomaly.tx_id}`}
        className="animate-drawer-in relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#DCE1E8] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DCE1E8] bg-[#F8FAFC] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-base font-bold text-[#111827]">{anomaly.tx_id}</h2>
              <span className="rounded border border-[#CBD3DF] bg-white px-2 py-0.5 font-mono text-xs text-[#334155]">
                {anomaly.invoice_no}
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-xs font-medium ${ruleMeta.badgeCls}`}
              >
                {ruleMeta.label}
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeCls}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#475569] tabular-nums">
              Exception #{anomaly.anomaly_id} · Severity {anomaly.severity_score.toFixed(1)}/100 ·{' '}
              {formatTimestamp(anomaly.tx_timestamp)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {queueTotal > 1 && (
              <div className="mr-1 inline-flex items-center rounded border border-[#CBD3DF] bg-white">
                <button
                  type="button"
                  disabled={queuePosition <= 0}
                  onClick={() => onNavigateQueue?.(-1)}
                  aria-label="Previous exception in queue"
                  className="p-1.5 text-[#334155] hover:bg-[#ECEFF3] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span
                  className="border-x border-[#DCE1E8] px-2 font-mono text-xs text-[#475569] tabular-nums"
                  title={
                    queuePosition < 0
                      ? 'This item no longer matches the active table filter'
                      : undefined
                  }
                >
                  {queuePosition >= 0 ? `${queuePosition + 1}/${queueTotal}` : `—/${queueTotal}`}
                </span>
                <button
                  type="button"
                  disabled={queuePosition >= queueTotal - 1}
                  onClick={() => onNavigateQueue?.(1)}
                  aria-label="Next exception in queue"
                  className="p-1.5 text-[#334155] hover:bg-[#ECEFF3] disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              ref={closeBtnRef}
              type="button"
              disabled={isBusy}
              onClick={onClose}
              aria-label="Close forensic dossier"
              className="rounded border border-[#CBD3DF] bg-white p-1.5 text-[#475569] transition-colors hover:bg-[#ECEFF3] hover:text-[#111827] disabled:opacity-45"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Deterministic Evidence */}
          <section className="rounded-md border border-[#DCE1E8] bg-[#F8FAFC] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
              Deterministic Rule Evidence
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[#475569]">Transaction Amount</p>
                <p className="mt-0.5 font-mono text-base font-bold text-[#111827] tabular-nums">
                  {formatCurrency(anomaly.amount)}
                </p>
              </div>
              <div>
                <p className="text-[#475569]">Vendor Counterparty</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <p className="font-semibold text-[#111827]">{anomaly.vendor_name}</p>
                  {!anomaly.vendor_is_approved && (
                    <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-xs font-semibold text-[#991B1B]">
                      Unapproved
                    </span>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-xs text-[#475569]">
                  {anomaly.vendor_id} · {anomaly.vendor_risk_tier} Risk
                </p>
              </div>
              <div>
                <p className="text-[#475569]">Originator</p>
                <p className="mt-0.5 font-semibold text-[#111827]">{anomaly.department}</p>
                <p className="font-mono text-xs text-[#475569]">{anomaly.employee_id}</p>
              </div>
              <div>
                <p className="text-[#475569]">Spend Category</p>
                <p className="mt-0.5 text-[#111827]">{anomaly.category}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[#475569]">Ledger Description</p>
                <p className="mt-0.5 text-[#111827]">{anomaly.description}</p>
              </div>
            </div>

            <div className="mt-3 border-t border-[#DCE1E8] pt-3 text-xs">
              <p className="font-medium text-[#475569]">Rule Trigger Summary</p>
              <p className="mt-1 leading-relaxed text-[#111827]">{anomaly.rule_details}</p>
            </div>
          </section>

          {/* Signature Move: 3-Node Evidence Chain Strip */}
          <section aria-label="Evidence Verification Chain">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
              Evidence Verification Chain
            </h3>
            <div className="grid grid-cols-1 divide-y divide-[#DCE1E8] rounded-md border border-[#DCE1E8] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-3 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-[#475569]">
                  <Database className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                  <span>1. Vendor History</span>
                </div>
                <p className="mt-1 font-semibold text-[#111827]">
                  {vendorStep
                    ? vendorStep.is_approved
                      ? `Approved (${vendorStep.risk_tier})`
                      : `Unapproved (${vendorStep.risk_tier})`
                    : 'Pending check'}
                </p>
              </div>

              <div className="p-3 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-[#475569]">
                  <ClipboardCheck className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                  <span>2. ERP Approval Log</span>
                </div>
                <p className="mt-1 font-semibold text-[#111827]">
                  {erpStep
                    ? erpStep.status === 'Approved'
                      ? `Signed (${erpStep.approver_role || 'ERP'})`
                      : `${erpStep.status} Sign-off`
                    : 'Pending check'}
                </p>
              </div>

              <div className="p-3 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-[#475569]">
                  <BookOpen className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                  <span>3. Policy Corpus</span>
                </div>
                <p className="mt-1 font-semibold text-[#111827]">
                  {policyClauseShort || 'Pending retrieval'}
                </p>
              </div>
            </div>
          </section>

          {/* Investigation Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#111827]">
                Forensic Agent Investigation
              </h3>

              {investigation && (
                <button
                  type="button"
                  onClick={handleRunAgent}
                  disabled={runningAgent}
                  className="inline-flex items-center gap-1.5 rounded border border-[#CBD3DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${runningAgent ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Re-run Investigation
                </button>
              )}
            </div>

            {loadingInv ? (
              <div className="flex items-center justify-center rounded-md border border-[#DCE1E8] bg-[#F8FAFC] py-10 text-xs text-[#475569]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1E40AF]" aria-hidden="true" />
                Loading saved forensic dossier...
              </div>
            ) : !investigation ? (
              <div className="rounded-md border border-dashed border-[#CBD3DF] bg-[#F8FAFC] p-6 text-center">
                <p className="text-sm font-medium text-[#111827]">
                  No investigation dossier executed yet
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-[#475569]">
                  Execute the tool-calling audit loop to inspect vendor SQL history, verify the ERP approval log, and match relevant policy clauses.
                </p>
                <button
                  type="button"
                  onClick={handleRunAgent}
                  disabled={runningAgent}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E3A8A] disabled:opacity-60"
                >
                  {runningAgent ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Executing Tool Checks...
                    </>
                  ) : (
                    <>
                      <FileSearch className="h-4 w-4" aria-hidden="true" />
                      Run Forensic Investigation
                    </>
                  )}
                </button>
              </div>
            ) : (
              <>
                {/* Structured Audit Memo */}
                <div className="rounded-md border border-[#DCE1E8] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFF3] pb-3">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                      <span className="text-xs font-semibold uppercase tracking-[0.04em] text-[#111827]">
                        Structured Audit Memo
                      </span>
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${riskMeta.cls}`}
                    >
                      RISK: {investigation.risk_level}
                    </span>
                  </div>

                  <div className="mt-3 space-y-3 text-xs">
                    <div>
                      <p className="font-medium text-[#475569]">Violated Policy Clause</p>
                      <button
                        type="button"
                        onClick={() => onOpenPolicyClause?.(policyClauseShort)}
                        className="mt-1 inline-flex items-center gap-1.5 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-left font-medium text-[#1E40AF] transition-colors hover:bg-[#DBEAFE]"
                      >
                        <span>{investigation.violated_policy_clause}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </button>
                    </div>

                    <div>
                      <p className="font-medium text-[#475569]">Evidence Summary</p>
                      <p className="mt-1 leading-relaxed text-[#111827]">
                        {investigation.evidence_summary}
                      </p>
                    </div>

                    <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                      <p className="font-semibold text-[#065F46]">Recommended Remediation Action</p>
                      <p className="mt-1 leading-relaxed text-[#064E3B]">
                        {investigation.recommended_action}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Structured Tool Trace Timeline */}
                <div>
                  <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
                    Tool Execution Trace ({investigation.tool_trace?.length || 0} checks)
                  </h4>
                  <div className="space-y-2.5">
                    {(investigation.tool_trace || []).map((trace) => {
                      const isOpen = !!expandedSteps[trace.step];
                      const showRaw = !!rawJsonSteps[trace.step];
                      const toolMeta = TOOL_LABELS[trace.tool_name] || {
                        title: trace.tool_name,
                        icon: FileSearch,
                      };
                      const ToolIcon = toolMeta.icon;

                      return (
                        <div
                          key={trace.step}
                          className="overflow-hidden rounded-md border border-[#DCE1E8] bg-white"
                        >
                          <button
                            type="button"
                            onClick={() => toggleStep(trace.step)}
                            className="flex w-full items-center justify-between gap-2 bg-[#F8FAFC] px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#ECEFF3]"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#CBD3DF] bg-white font-mono text-xs font-semibold text-[#111827]">
                                {trace.step}
                              </span>
                              <ToolIcon className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                              <span className="font-semibold text-[#111827]">{toolMeta.title}</span>
                              <span className="hidden font-mono text-xs text-[#525E70] sm:inline">
                                ({trace.tool_name})
                              </span>
                            </div>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="space-y-3 border-t border-[#DCE1E8] p-3.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-xs text-[#475569]">
                                  Args: {JSON.stringify(trace.arguments)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleRawJson(trace.step)}
                                  className="inline-flex items-center gap-1 rounded border border-[#CBD3DF] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                                >
                                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  {showRaw ? 'Formatted View' : 'Raw JSON'}
                                </button>
                              </div>

                              {showRaw ? (
                                <pre className="max-h-56 overflow-auto rounded border border-[#DCE1E8] bg-[#F8FAFC] p-2.5 font-mono text-xs text-[#111827]">
                                  {JSON.stringify(trace.result, null, 2)}
                                </pre>
                              ) : (
                                <FormattedToolResult toolName={trace.tool_name} result={trace.result} />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Sticky Auditor Sign-Off Dock */}
        <div className="border-t border-[#DCE1E8] bg-[#F8FAFC] px-5 py-4">
          <label htmlFor="reviewer-notes" className="block text-xs font-semibold text-[#111827]">
            Auditor Sign-Off Notes
          </label>
          <textarea
            id="reviewer-notes"
            name="reviewer_notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record ERP ticket reference, vendor confirmation, or Audit Lead escalation rationale..."
            className="mt-1.5 w-full rounded border border-[#CBD3DF] bg-white px-3 py-2 text-base text-[#111827] placeholder:text-[#525E70] focus:border-[#1E40AF] focus:outline-none sm:text-xs"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#475569]">
              {anomaly.reviewed_at
                ? `Reviewed ${formatTimestamp(anomaly.reviewed_at)}`
                : 'Awaiting auditor determination'}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {anomaly.review_status !== 'OPEN' && (
                <button
                  type="button"
                  disabled={savingReview}
                  onClick={() => handleReview('OPEN')}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-[#CBD3DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#ECEFF3] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reopen
                </button>
              )}

              <button
                type="button"
                disabled={savingReview}
                onClick={() => handleReview('APPROVED_FALSE_POSITIVE')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-[#047857]/40 bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#065F46] transition-colors hover:bg-[#D1FAE5] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mark False Positive
              </button>

              <button
                type="button"
                disabled={savingReview}
                onClick={() => handleReview('ESCALATED')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] disabled:opacity-50"
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Escalate to Audit Lead
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
