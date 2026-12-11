import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  DatabaseBackup,
  BookOpen,
  Upload,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  fetchAnomalies,
  fetchDashboardSummary,
  fetchSystemStatus,
  runScreening,
  seedAndScreen,
} from './api/client';
import KpiStrip from './components/KpiStrip';
import BenfordChart from './components/BenfordChart';
import AnomalyTable from './components/AnomalyTable';
import AgentTraceDrawer from './components/AgentTraceDrawer';
import PolicyModal from './components/PolicyModal';
import CsvUploadModal from './components/CsvUploadModal';
import ConfirmModal from './components/ConfirmModal';

const INITIAL_FILTERS = {
  rule_type: 'ALL',
  department: 'ALL',
  review_status: 'ALL',
};

export default function App() {
  const [summary, setSummary] = useState(null);
  const [systemStatus, setSystemStatus] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [filterResetNonce, setFilterResetNonce] = useState(0);
  const [selectedAnomaly, setSelectedAnomaly] = useState(null);
  const [drawerQueue, setDrawerQueue] = useState([]);
  const [policyModal, setPolicyModal] = useState({ open: false, query: '' });
  const [uploadOpen, setUploadOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'rescreen' | 'reseed' | null
  const [loading, setLoading] = useState(true);
  const [screening, setScreening] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [banner, setBanner] = useState(null);

  const anyModalOrDrawerOpen =
    Boolean(selectedAnomaly) || policyModal.open || uploadOpen || confirmAction !== null;

  useEffect(() => {
    if (!anyModalOrDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOrDrawerOpen]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumData, anomData, sysData] = await Promise.all([
        fetchDashboardSummary(),
        fetchAnomalies(filters),
        fetchSystemStatus().catch(() => null),
      ]);
      setSummary(sumData);
      setAnomalies(anomData);
      if (sysData) setSystemStatus(sysData);
      setSelectedAnomaly((prev) => {
        if (!prev) return null;
        const found = anomData.find((a) => a.anomaly_id === prev.anomaly_id);
        return found || prev;
      });
      setDrawerQueue((prevQueue) =>
        prevQueue.length > 0
          ? prevQueue
              .map((item) => anomData.find((a) => a.anomaly_id === item.anomaly_id))
              .filter(Boolean)
          : anomData
      );
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetAllFiltersAndRefresh = async () => {
    const hasFilter =
      filters.rule_type !== 'ALL' ||
      filters.department !== 'ALL' ||
      filters.review_status !== 'ALL';
    setFilterResetNonce((n) => n + 1);
    if (hasFilter) {
      setFilters(INITIAL_FILTERS);
    } else {
      await loadData();
    }
  };

  const executeRescreen = async () => {
    setScreening(true);
    setBanner(null);
    try {
      const res = await runScreening();
      setConfirmAction(null);
      setSelectedAnomaly(null);
      await resetAllFiltersAndRefresh();
      setBanner({
        type: 'info',
        text: `Deterministic audit screen completed: ${res.total_flagged} exceptions flagged across ${res.total_screened.toLocaleString()} transactions.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setScreening(false);
    }
  };

  const handleRescreenClick = () => {
    const hasTriageWork =
      (summary?.escalated_cases || 0) > 0 || (summary?.approved_false_positives || 0) > 0;
    if (hasTriageWork) {
      setConfirmAction('rescreen');
    } else {
      executeRescreen();
    }
  };

  const executeReseed = async () => {
    setSeeding(true);
    setBanner(null);
    try {
      const res = await seedAndScreen();
      setConfirmAction(null);
      setSelectedAnomaly(null);
      await resetAllFiltersAndRefresh();
      setBanner({
        type: 'info',
        text: `Synthetic ledger restored: ${res.transactions_seeded.toLocaleString()} transactions and ${res.vendors_seeded} vendors seeded (${res.screening.total_flagged} exceptions flagged).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSeeding(false);
    }
  };

  const handleCsvUploaded = async (res) => {
    setSelectedAnomaly(null);
    await resetAllFiltersAndRefresh();
    const txWord = res.transactions_imported === 1 ? 'transaction' : 'transactions';
    const vendorWord = res.vendors_created === 1 ? 'new vendor' : 'new vendors';
    const flagWord = res.screening.total_flagged === 1 ? 'exception' : 'exceptions';
    setBanner({
      type: 'info',
      text: `Imported ${res.transactions_imported} CSV ${txWord} (${res.vendors_created} ${vendorWord}) — ${res.screening.total_flagged} total ${flagWord} flagged.`,
    });
  };

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectRuleFromChart = (ruleType) => {
    setFilters((prev) => ({
      ...prev,
      rule_type: ruleType === 'ALL' || prev.rule_type === ruleType ? 'ALL' : ruleType,
    }));
  };

  const handleSelectAnomaly = (row, currentOrderedList) => {
    setDrawerQueue(currentOrderedList && currentOrderedList.length > 0 ? currentOrderedList : anomalies);
    setSelectedAnomaly(row);
  };

  const handleNavigateQueue = (delta) => {
    if (!selectedAnomaly || drawerQueue.length === 0) return;
    const idx = drawerQueue.findIndex((a) => a.anomaly_id === selectedAnomaly.anomaly_id);
    if (idx === -1) {
      if (delta > 0) setSelectedAnomaly(drawerQueue[0]);
      return;
    }
    const next = drawerQueue[idx + delta];
    if (next) setSelectedAnomaly(next);
  };

  const handleDrawerUpdated = async (message, patchedFields = null) => {
    if (patchedFields) {
      setSelectedAnomaly((prev) => (prev ? { ...prev, ...patchedFields } : prev));
    }
    await loadData();
    if (message) {
      setBanner({ type: 'info', text: message });
    }
  };

  const closeDrawer = useCallback(() => setSelectedAnomaly(null), []);
  const closePolicyModal = useCallback(() => setPolicyModal({ open: false, query: '' }), []);
  const closeUploadModal = useCallback(() => setUploadOpen(false), []);
  const closeConfirmModal = useCallback(() => setConfirmAction(null), []);

  const queuePosition = selectedAnomaly
    ? drawerQueue.findIndex((a) => a.anomaly_id === selectedAnomaly.anomaly_id)
    : -1;

  const departments = summary?.departments || [
    'IT',
    'Marketing',
    'Operations',
    'Finance',
    'HR',
    'Travel',
  ];

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111827]">
      {/* Deep Prussian Navy Institutional Command Header */}
      <header className="sticky top-0 z-30 border-b border-[#0B1524] bg-[#132238] text-white">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2.5 px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex items-center gap-3">
            {/* Bespoke Architectural Ledger Brand Emblem */}
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="2" y="2" width="24" height="24" rx="4" fill="#1D314F" stroke="#60A5FA" strokeWidth="1.5" />
              <path d="M8 10.5H20M8 14.5H15M8 18.5H13" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M16.5 18L18.2 19.7L21.5 16" stroke="#60A5FA" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-white">
                  AuditCopilot
                </h1>
                {systemStatus && (
                  <span
                    className="max-w-full truncate rounded border border-white/15 bg-white/10 px-2 py-0.5 text-xs font-medium text-[#E2E8F0]"
                    title={`Active investigation backend: ${systemStatus.llm_model}`}
                  >
                    {systemStatus.mock_llm ? 'Deterministic Engine' : `Live Agent · ${systemStatus.llm_model}`}
                  </span>
                )}
              </div>
              <p className="hidden text-xs text-[#CBD5E1] sm:block">
                Internal Audit &amp; Continuous Expense Screening Workbench
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPolicyModal({ open: true, query: '' })}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-white/20 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15 sm:px-3"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" />
              Policy Corpus
            </button>

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-white/20 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15 sm:px-3"
            >
              <Upload className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
              Import CSV
            </button>

            <button
              type="button"
              onClick={handleRescreenClick}
              disabled={screening || seeding}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded bg-white px-3 py-1.5 text-xs font-semibold text-[#132238] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50 sm:px-3.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#1E40AF] ${screening ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Re-run Screen
            </button>

            {/* Spatially isolated destructive reset control */}
            <span className="mx-1 hidden h-5 w-px bg-white/15 sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setConfirmAction('reseed')}
              disabled={screening || seeding}
              title="Restore synthetic 3,000-transaction baseline and clear triage history"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-white/15 px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#FCA5A5]/50 hover:bg-[#991B1B]/30 hover:text-white disabled:opacity-50"
            >
              <DatabaseBackup className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Seed
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-[1400px] space-y-5 px-4 py-6 sm:px-6">
        {banner && (
          <div
            role={banner.type === 'error' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-xs ${
              banner.type === 'error'
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.type === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="font-medium">{banner.text}</span>
            </div>
            <div className="flex items-center gap-2">
              {banner.type === 'error' && (
                <button
                  type="button"
                  onClick={loadData}
                  className="rounded border border-[#FECACA] bg-white px-2.5 py-1 font-semibold text-[#991B1B] hover:bg-[#FEF2F2]"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss notification"
                className="rounded p-1 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <KpiStrip
          summary={summary}
          loading={loading}
          activeStatus={filters.review_status}
          onSelectStatus={(status) => handleFilterChange('review_status', status)}
        />

        <BenfordChart
          summary={summary}
          activeRule={filters.rule_type}
          onSelectRule={handleSelectRuleFromChart}
        />

        <AnomalyTable
          anomalies={anomalies}
          summary={summary}
          filters={filters}
          filterResetNonce={filterResetNonce}
          departments={departments}
          onFilterChange={handleFilterChange}
          onResetFilters={() => setFilters(INITIAL_FILTERS)}
          selectedId={selectedAnomaly?.anomaly_id}
          onSelectAnomaly={handleSelectAnomaly}
          loading={loading}
        />
      </main>

      <AgentTraceDrawer
        anomaly={selectedAnomaly}
        hasOverlayOpen={policyModal.open || uploadOpen || confirmAction !== null}
        queuePosition={queuePosition}
        queueTotal={drawerQueue.length}
        onNavigateQueue={handleNavigateQueue}
        onOpenPolicyClause={(clause) => setPolicyModal({ open: true, query: clause || '' })}
        onClose={closeDrawer}
        onUpdated={handleDrawerUpdated}
      />

      <PolicyModal
        open={policyModal.open}
        initialQuery={policyModal.query}
        onClose={closePolicyModal}
      />

      <CsvUploadModal
        open={uploadOpen}
        onClose={closeUploadModal}
        onUploaded={handleCsvUploaded}
      />

      <ConfirmModal
        open={confirmAction === 'reseed'}
        title="Restore 3,000-Transaction Synthetic Seed?"
        description="This replaces all current ledger rows (including uploaded CSV data), clears saved forensic investigations, and resets every Escalated or False Positive review back to Open."
        confirmLabel="Restore Seed & Clear Reviews"
        tone="danger"
        loading={seeding}
        onConfirm={executeReseed}
        onCancel={closeConfirmModal}
      />

      <ConfirmModal
        open={confirmAction === 'rescreen'}
        title="Re-run Deterministic Audit Screening?"
        description="Re-running the SQL/Pandas screening engine recomputes all anomaly flags across the ledger and clears existing review statuses and saved investigation traces."
        confirmLabel="Re-run Screening"
        tone="warning"
        loading={screening}
        onConfirm={executeRescreen}
        onCancel={closeConfirmModal}
      />
    </div>
  );
}
