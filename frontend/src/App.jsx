import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  DatabaseBackup,
  Filter,
  BookOpen,
  Upload,
} from 'lucide-react';
import {
  fetchAnomalies,
  fetchDashboardSummary,
  runScreening,
  seedAndScreen,
} from './api/client';
import KpiStrip from './components/KpiStrip';
import BenfordChart from './components/BenfordChart';
import AnomalyTable from './components/AnomalyTable';
import AgentTraceDrawer from './components/AgentTraceDrawer';
import PolicyModal from './components/PolicyModal';
import CsvUploadModal from './components/CsvUploadModal';

export default function App() {
  const [summary, setSummary] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [filters, setFilters] = useState({
    rule_type: 'ALL',
    department: 'ALL',
    review_status: 'ALL',
  });
  const [selectedAnomaly, setSelectedAnomaly] = useState(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [screening, setScreening] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumData, anomData] = await Promise.all([
        fetchDashboardSummary(),
        fetchAnomalies(filters),
      ]);
      setSummary(sumData);
      setAnomalies(anomData);
      setSelectedAnomaly((prev) =>
        prev ? anomData.find((a) => a.anomaly_id === prev.anomaly_id) || null : null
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

  const handleRescreen = async () => {
    setScreening(true);
    setBanner(null);
    try {
      const res = await runScreening();
      await loadData();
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

  const handleReseed = async () => {
    setSeeding(true);
    setBanner(null);
    try {
      const res = await seedAndScreen();
      await loadData();
      setBanner({
        type: 'info',
        text: `Dataset reset: ${res.transactions_seeded.toLocaleString()} transactions and ${res.vendors_seeded} vendors seeded (${res.screening.total_flagged} anomalies detected).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSeeding(false);
    }
  };

  const handleCsvUploaded = async (res) => {
    await loadData();
    setBanner({
      type: 'info',
      text: `Imported ${res.transactions_imported} CSV transactions (${res.vendors_created} new vendors) — ${res.screening.total_flagged} total anomalies detected.`,
    });
  };

  const handleSelectRuleFromChart = (ruleType) => {
    setFilters((prev) => ({
      ...prev,
      rule_type: prev.rule_type === ruleType ? 'ALL' : ruleType,
    }));
  };

  const departments = summary?.departments || ['IT', 'Marketing', 'Operations', 'Finance', 'HR', 'Travel'];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10">
              <ShieldCheck className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-100">
                AuditCopilot
              </h1>
              <p className="text-xs text-slate-400">
                Deterministic Expense Screening &amp; Agentic Investigation Workbench
              </p>
            </div>
          </div>

          {/* Filters + Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs text-slate-400">
              <Filter className="h-3.5 w-3.5" />
            </div>

            <select
              id="filter-rule-type"
              name="rule_type"
              aria-label="Filter by Rule Type"
              value={filters.rule_type}
              onChange={(e) => setFilters((f) => ({ ...f, rule_type: e.target.value }))}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="ALL">All Rules</option>
              <option value="DUPLICATE_INVOICE">Duplicate Invoice</option>
              <option value="THRESHOLD_SPLITTING">Threshold Splitting</option>
              <option value="SPEND_OUTLIER">Spend Outlier</option>
              <option value="OFF_HOURS_ENTRY">Off-Hours Entry</option>
            </select>

            <select
              id="filter-department"
              name="department"
              aria-label="Filter by Department"
              value={filters.department}
              onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              id="filter-review-status"
              name="review_status"
              aria-label="Filter by Review Status"
              value={filters.review_status}
              onChange={(e) => setFilters((f) => ({ ...f, review_status: e.target.value }))}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="ESCALATED">Escalated</option>
              <option value="APPROVED_FALSE_POSITIVE">False Positive</option>
            </select>

            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-400" />
              Policy
            </button>

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5 text-emerald-400" />
              Upload CSV
            </button>

            <button
              type="button"
              onClick={handleRescreen}
              disabled={screening || seeding}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${screening ? 'animate-spin' : ''}`} />
              Re-run Screening
            </button>

            <button
              type="button"
              onClick={handleReseed}
              disabled={screening || seeding}
              title="Re-seed 3,000 synthetic transactions and reset reviews"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50"
            >
              <DatabaseBackup className="h-3.5 w-3.5" />
              Reset Seed
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {banner && (
          <div
            className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-xs ${
              banner.type === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-200'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="ml-4 text-slate-400 hover:text-slate-100"
            >
              Dismiss
            </button>
          </div>
        )}

        <KpiStrip summary={summary} loading={loading} />
        <BenfordChart summary={summary} onSelectRule={handleSelectRuleFromChart} />
        <AnomalyTable
          anomalies={anomalies}
          filters={filters}
          selectedId={selectedAnomaly?.anomaly_id}
          onSelectAnomaly={setSelectedAnomaly}
          loading={loading}
        />
      </main>

      <AgentTraceDrawer
        anomaly={selectedAnomaly}
        onClose={() => setSelectedAnomaly(null)}
        onUpdated={loadData}
      />

      <PolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
      <CsvUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={handleCsvUploaded}
      />
    </div>
  );
}
