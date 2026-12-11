import React, { useMemo, useState } from 'react';
import {
  Bot,
  Eye,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Search,
  ArrowUpDown,
  Download,
  FileText,
} from 'lucide-react';
import { getExportCsvUrl, getExportReportUrl } from '../api/client';

const RULE_STYLES = {
  DUPLICATE_INVOICE: {
    label: 'Duplicate Invoice',
    cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  THRESHOLD_SPLITTING: {
    label: 'Threshold Splitting',
    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  },
  SPEND_OUTLIER: {
    label: 'Spend Outlier',
    cls: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  },
  OFF_HOURS_ENTRY: {
    label: 'Off-Hours Entry',
    cls: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  },
};

const STATUS_STYLES = {
  OPEN: {
    label: 'Open',
    icon: AlertCircle,
    cls: 'border-slate-700 bg-slate-800/90 text-slate-200',
  },
  APPROVED_FALSE_POSITIVE: {
    label: 'False Positive',
    icon: CheckCircle2,
    cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  ESCALATED: {
    label: 'Escalated',
    icon: ShieldAlert,
    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  },
};

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val || 0);

export default function AnomalyTable({
  anomalies,
  filters,
  selectedId,
  onSelectAnomaly,
  loading,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState({ key: 'severity_score', dir: 'desc' });

  const toggleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  };

  const visibleAnomalies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = !q
      ? anomalies
      : anomalies.filter(
          (row) =>
            row.tx_id.toLowerCase().includes(q) ||
            row.invoice_no.toLowerCase().includes(q) ||
            row.vendor_name.toLowerCase().includes(q) ||
            row.vendor_id.toLowerCase().includes(q) ||
            row.employee_id.toLowerCase().includes(q) ||
            row.category.toLowerCase().includes(q)
        );

    return [...filtered].sort((a, b) => {
      const mul = sortBy.dir === 'asc' ? 1 : -1;
      if (sortBy.key === 'amount' || sortBy.key === 'severity_score') {
        return (a[sortBy.key] - b[sortBy.key]) * mul;
      }
      return String(a[sortBy.key] || '').localeCompare(String(b[sortBy.key] || '')) * mul;
    });
  }, [anomalies, searchTerm, sortBy]);

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/80">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Flagged Exceptions Queue</h2>
          <p className="text-xs text-slate-400">
            Select any row to inspect transaction evidence, run the AI Audit Agent, or record an auditor decision
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="anomaly-search"
              name="anomaly_search"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Tx ID, vendor, employee..."
              className="w-56 rounded-md border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <a
            href={getExportCsvUrl(filters)}
            download="audit_copilot_anomalies.csv"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            Export CSV
          </a>

          <a
            href={getExportReportUrl(filters?.review_status === 'APPROVED_FALSE_POSITIVE' ? 'ALL' : filters?.review_status || 'ESCALATED')}
            download="audit_copilot_report.md"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
          >
            <FileText className="h-3.5 w-3.5 text-amber-400" />
            Audit Memo (.md)
          </a>

          <span className="rounded border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 font-mono text-xs text-slate-300 tabular-nums">
            {visibleAnomalies.length} {visibleAnomalies.length === 1 ? 'exception' : 'exceptions'}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('tx_id')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Tx ID
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('vendor_name')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Vendor
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('amount')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Amount
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3">Rule Triggered</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('severity_score')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Severity
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('review_status')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Status
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading && visibleAnomalies.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                  Loading flagged anomalies...
                </td>
              </tr>
            ) : visibleAnomalies.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                  No exceptions match the current filter or search selection.
                </td>
              </tr>
            ) : (
              visibleAnomalies.map((row) => {
                const ruleMeta = RULE_STYLES[row.rule_type] || {
                  label: row.rule_type,
                  cls: 'border-slate-700 bg-slate-800 text-slate-300',
                };
                const statusMeta = STATUS_STYLES[row.review_status] || STATUS_STYLES.OPEN;
                const StatusIcon = statusMeta.icon;
                const isSelected = selectedId === row.anomaly_id;

                const sevBarColor =
                  row.severity_score >= 85
                    ? 'bg-rose-500'
                    : row.severity_score >= 70
                    ? 'bg-amber-500'
                    : 'bg-sky-500';

                return (
                  <tr
                    key={row.anomaly_id}
                    onClick={() => onSelectAnomaly(row)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-sky-500/10' : 'hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="font-mono font-medium text-slate-100">{row.tx_id}</div>
                      <div className="font-mono text-[11px] text-slate-400">{row.invoice_no}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-100">
                        <span>{row.vendor_name}</span>
                        {row.vendor_is_approved === 0 && (
                          <span className="rounded border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                            Unapproved
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {row.vendor_id} · {row.vendor_risk_tier} Risk
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-200">{row.department}</div>
                      <div className="text-[11px] text-slate-400">{row.category}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-slate-100 tabular-nums">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${ruleMeta.cls}`}
                      >
                        {ruleMeta.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${sevBarColor}`}
                            style={{ width: `${Math.min(100, row.severity_score)}%` }}
                          />
                        </div>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {row.severity_score.toFixed(1)}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${statusMeta.cls}`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAnomaly(row);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          row.has_investigation
                            ? 'border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                            : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-600 hover:bg-slate-700'
                        }`}
                      >
                        {row.has_investigation ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            View Trace
                          </>
                        ) : (
                          <>
                            <Bot className="h-3.5 w-3.5" />
                            Investigate
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
