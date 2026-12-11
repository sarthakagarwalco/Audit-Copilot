import React, { useEffect, useState } from 'react';
import {
  X,
  Bot,
  Loader2,
  ChevronDown,
  ChevronRight,
  FileText,
  CheckCircle2,
  ShieldAlert,
  Database,
  BookOpen,
  ClipboardCheck,
  RefreshCw,
} from 'lucide-react';
import { getInvestigation, runInvestigation, submitReview } from '../api/client';

const RISK_BADGE = {
  CRITICAL: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  HIGH: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  MEDIUM: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  LOW: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

const TOOL_ICONS = {
  query_vendor_history: Database,
  search_policy_docs: BookOpen,
  check_approval_record: ClipboardCheck,
};

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val || 0);

export default function AgentTraceDrawer({ anomaly, onClose, onUpdated }) {
  const [investigation, setInvestigation] = useState(null);
  const [loadingInv, setLoadingInv] = useState(false);
  const [runningAgent, setRunningAgent] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [expandedSteps, setExpandedSteps] = useState({ 1: true, 2: true, 3: true });

  useEffect(() => {
    if (!anomaly) return;
    setNotes(anomaly.reviewer_notes || '');
    setError('');
    setInvestigation(null);

    if (anomaly.has_investigation) {
      setLoadingInv(true);
      getInvestigation(anomaly.anomaly_id)
        .then((data) => {
          setInvestigation(data);
        })
        .catch((err) => {
          if (err.status !== 404) {
            setError(err.message);
          }
        })
        .finally(() => setLoadingInv(false));
    }
  }, [anomaly]);

  useEffect(() => {
    if (!anomaly) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [anomaly, onClose]);

  if (!anomaly) return null;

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
      onUpdated?.();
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
      await submitReview(anomaly.anomaly_id, {
        review_status: status,
        reviewer_notes: notes,
      });
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingReview(false);
    }
  };

  const toggleStep = (step) => {
    setExpandedSteps((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Investigation drawer for ${anomaly.tx_id}`}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-900 shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-semibold text-slate-100">
                {anomaly.tx_id}
              </span>
              <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                {anomaly.invoice_no}
              </span>
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300">
                {anomaly.rule_type}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Anomaly #{anomaly.anomaly_id} · Severity {anomaly.severity_score.toFixed(1)}/100 · Status:{' '}
              <span className="font-medium text-slate-200">{anomaly.review_status}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-md border border-slate-800 p-1.5 text-slate-400 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Transaction & Rule Details */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Transaction &amp; Screening Evidence
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-slate-400">Amount</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                  {formatCurrency(anomaly.amount)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Vendor</p>
                <p className="mt-0.5 font-medium text-slate-100">{anomaly.vendor_name}</p>
                <p className="font-mono text-[11px] text-slate-400">
                  {anomaly.vendor_id} · {anomaly.vendor_is_approved ? 'Approved' : 'UNAPPROVED'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Department / Employee</p>
                <p className="mt-0.5 font-medium text-slate-100">{anomaly.department}</p>
                <p className="font-mono text-[11px] text-slate-400">{anomaly.employee_id}</p>
              </div>
              <div>
                <p className="text-slate-400">Category</p>
                <p className="mt-0.5 text-slate-200">{anomaly.category}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400">Posted Timestamp</p>
                <p className="mt-0.5 font-mono text-slate-200">{anomaly.tx_timestamp}</p>
              </div>
            </div>
            <div className="mt-3 border-t border-slate-800/80 pt-3 text-xs">
              <p className="text-slate-400">Deterministic Rule Finding</p>
              <p className="mt-1 leading-relaxed text-slate-200">{anomaly.rule_details}</p>
            </div>
          </div>

          {/* Agent Investigation Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  AI Audit Agent Investigation
                </h3>
              </div>

              {investigation && (
                <button
                  type="button"
                  onClick={handleRunAgent}
                  disabled={runningAgent}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${runningAgent ? 'animate-spin' : ''}`} />
                  Re-run Agent
                </button>
              )}
            </div>

            {loadingInv ? (
              <div className="flex items-center justify-center rounded-lg border border-slate-800 bg-slate-950/50 py-10 text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
                Loading saved investigation...
              </div>
            ) : !investigation ? (
              <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center">
                <p className="text-xs text-slate-300">
                  No agent investigation has been executed for this exception yet.
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  The agent will query vendor SQL history, check the ERP approval log, and search corporate policy clauses.
                </p>
                <button
                  type="button"
                  onClick={handleRunAgent}
                  disabled={runningAgent}
                  className="mt-4 inline-flex items-center gap-2 rounded-md bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-60"
                >
                  {runningAgent ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Running Agentic Tool Loop...
                    </>
                  ) : (
                    <>
                      <Bot className="h-4 w-4" />
                      Run AI Agent Investigation
                    </>
                  )}
                </button>
              </div>
            ) : (
              <>
                {/* Structured Audit Memo */}
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-sky-400" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Structured Audit Memo
                      </span>
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        RISK_BADGE[investigation.risk_level] || RISK_BADGE.HIGH
                      }`}
                    >
                      RISK: {investigation.risk_level}
                    </span>
                  </div>

                  <div className="mt-3 space-y-3 text-xs">
                    <div>
                      <p className="text-slate-400">Violated Policy Clause</p>
                      <p className="mt-1 inline-block rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-medium text-sky-300">
                        {investigation.violated_policy_clause}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Evidence Summary</p>
                      <p className="mt-1 leading-relaxed text-slate-200">
                        {investigation.evidence_summary}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Recommended Action</p>
                      <p className="mt-1 leading-relaxed text-emerald-200/90">
                        {investigation.recommended_action}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Expandable Agent Tool Trace Timeline */}
                <div>
                  <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Agent Tool Trace Timeline ({investigation.tool_trace?.length || 0} calls)
                  </h4>
                  <div className="space-y-2.5">
                    {(investigation.tool_trace || []).map((trace) => {
                      const isOpen = !!expandedSteps[trace.step];
                      const ToolIcon = TOOL_ICONS[trace.tool_name] || Bot;
                      return (
                        <div
                          key={trace.step}
                          className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/60"
                        >
                          <button
                            type="button"
                            onClick={() => toggleStep(trace.step)}
                            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-800/60"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-700 bg-slate-800 font-mono text-[10px] text-slate-300">
                                {trace.step}
                              </span>
                              <ToolIcon className="h-3.5 w-3.5 text-sky-400" />
                              <span className="font-mono font-medium text-slate-100">
                                {trace.tool_name}
                              </span>
                            </div>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-slate-400" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-400" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="space-y-2 border-t border-slate-800/80 px-3.5 py-3 text-[11px]">
                              <div>
                                <p className="font-medium text-slate-400">Input Arguments</p>
                                <pre className="mt-1 overflow-x-auto rounded bg-slate-900 p-2 font-mono text-sky-300">
                                  {JSON.stringify(trace.arguments, null, 2)}
                                </pre>
                              </div>
                              <div>
                                <p className="font-medium text-slate-400">Raw Tool Output</p>
                                <pre className="mt-1 max-h-56 overflow-auto rounded bg-slate-900 p-2 font-mono text-slate-200">
                                  {JSON.stringify(trace.result, null, 2)}
                                </pre>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Bottom Human-in-the-Loop Action Bar */}
        <div className="border-t border-slate-800 bg-slate-950/90 px-5 py-4">
          <label htmlFor="reviewer-notes" className="block text-xs font-medium text-slate-300">
            Auditor Review Notes
          </label>
          <textarea
            id="reviewer-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Document corroborating ERP ticket, vendor contact, or escalation rationale..."
            className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {anomaly.reviewed_at ? `Last reviewed: ${anomaly.reviewed_at}` : 'Pending auditor sign-off'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingReview}
                onClick={() => handleReview('APPROVED_FALSE_POSITIVE')}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark False Positive
              </button>
              <button
                type="button"
                disabled={savingReview}
                onClick={() => handleReview('ESCALATED')}
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Escalate to Audit Lead
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
