import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSearch,
  Eye,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Search,
  X,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
} from 'lucide-react';
import { getExportCsvUrl, getExportReportUrl } from '../api/client';
import {
  RULE_META,
  STATUS_META,
  formatCurrency,
  formatTimestamp,
  getSeverityTier,
} from '../utils/auditFormat';

const STATUS_ICONS = {
  OPEN: AlertCircle,
  APPROVED_FALSE_POSITIVE: CheckCircle2,
  ESCALATED: ShieldAlert,
};

export default function AnomalyTable({
  anomalies,
  summary,
  filters,
  filterResetNonce = 0,
  departments,
  onFilterChange,
  onResetFilters,
  selectedId,
  onSelectAnomaly,
  loading,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState({ key: 'severity_score', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const toggleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
    setPage(1);
  };

  const filteredAndSorted = useMemo(() => {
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
            row.category.toLowerCase().includes(q) ||
            row.department.toLowerCase().includes(q)
        );

    return [...filtered].sort((a, b) => {
      const mul = sortBy.dir === 'asc' ? 1 : -1;
      if (sortBy.key === 'amount' || sortBy.key === 'severity_score') {
        return (a[sortBy.key] - b[sortBy.key]) * mul;
      }
      return String(a[sortBy.key] || '').localeCompare(String(b[sortBy.key] || '')) * mul;
    });
  }, [anomalies, searchTerm, sortBy]);

  const totalItems = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [filters.rule_type, filters.department, filters.review_status, searchTerm]);

  useEffect(() => {
    if (filterResetNonce > 0) {
      setSearchTerm('');
      setPage(1);
    }
  }, [filterResetNonce]);

  const pagedAnomalies = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safePage, pageSize]);

  const hasActiveFilters =
    filters.rule_type !== 'ALL' ||
    filters.department !== 'ALL' ||
    filters.review_status !== 'ALL' ||
    searchTerm.trim() !== '';

  const statusTabs = [
    { key: 'ALL', label: 'All', count: summary?.exception_count },
    { key: 'OPEN', label: 'Open', count: summary?.open_exceptions },
    { key: 'ESCALATED', label: 'Escalated', count: summary?.escalated_cases },
    { key: 'APPROVED_FALSE_POSITIVE', label: 'False Positive', count: summary?.approved_false_positives },
  ];

  const renderSortIcon = (key) => {
    if (sortBy.key !== key) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />;
    }
    return sortBy.dir === 'asc' ? (
      <ChevronUp className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
    ) : (
      <ChevronDown className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
    );
  };

  const getAriaSort = (key) => {
    if (sortBy.key !== key) return 'none';
    return sortBy.dir === 'asc' ? 'ascending' : 'descending';
  };

  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <section
      aria-label="Flagged Exceptions Queue"
      className="overflow-hidden rounded-md border border-[#DCE1E8] bg-white"
    >
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[#DCE1E8] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111827]">Flagged Exceptions Queue</h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Select a transaction to inspect rule evidence, execute the forensic agent, and record sign-off
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getExportCsvUrl({ ...filters, search: searchTerm })}
              download="audit_copilot_anomalies.csv"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-[#CBD3DF] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
              Export CSV
            </a>

            <a
              href={getExportReportUrl({ ...filters, search: searchTerm })}
              download="audit_copilot_report.md"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-[#CBD3DF] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F8FAFC]"
            >
              <FileText className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
              Audit Memo (.md)
            </a>
          </div>
        </div>

        {/* Status Tabs + Filters + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Segmented Review Status Tabs */}
          <div
            role="tablist"
            aria-label="Filter exceptions by review status"
            className="inline-flex flex-wrap rounded border border-[#DCE1E8] bg-[#F4F5F7] p-0.5"
          >
            {statusTabs.map((tab) => {
              const active = filters.review_status === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onFilterChange?.('review_status', tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#475569] hover:text-[#111827]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-xs tabular-nums ${
                        active
                          ? 'bg-[#EFF6FF] text-[#1E40AF]'
                          : 'bg-[#E2E8F0]/70 text-[#475569]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Rule, Department & Search */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="filter-rule-type"
              name="rule_type"
              aria-label="Filter by Rule Type"
              value={filters.rule_type}
              onChange={(e) => onFilterChange?.('rule_type', e.target.value)}
              className="min-h-[34px] rounded border border-[#CBD3DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] focus:border-[#1E40AF] focus:outline-none"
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
              onChange={(e) => onFilterChange?.('department', e.target.value)}
              className="min-h-[34px] rounded border border-[#CBD3DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] focus:border-[#1E40AF] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {(departments || []).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525E70]"
                aria-hidden="true"
              />
              <input
                id="anomaly-search"
                name="anomaly_search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Tx ID, invoice, vendor..."
                aria-label="Search exceptions"
                className="min-h-[34px] w-full rounded border border-[#CBD3DF] bg-white py-1.5 pl-8 pr-7 text-base text-[#111827] placeholder:text-[#525E70] focus:border-[#1E40AF] focus:outline-none sm:text-xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search query"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#525E70] hover:bg-[#ECEFF3] hover:text-[#111827]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  onResetFilters?.();
                }}
                className="min-h-[34px] rounded border border-[#DCE1E8] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-[0.03em] text-[#475569]">
              <th scope="col" aria-sort={getAriaSort('tx_id')} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('tx_id')}
                  className="inline-flex items-center gap-1 uppercase tracking-[0.03em] hover:text-[#111827]"
                >
                  Transaction
                  {renderSortIcon('tx_id')}
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('vendor_name')} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('vendor_name')}
                  className="inline-flex items-center gap-1 uppercase tracking-[0.03em] hover:text-[#111827]"
                >
                  Vendor
                  {renderSortIcon('vendor_name')}
                </button>
              </th>
              <th scope="col" className="px-4 py-3">
                Dept &amp; Category
              </th>
              <th scope="col" aria-sort={getAriaSort('amount')} className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('amount')}
                  className="inline-flex items-center gap-1 uppercase tracking-[0.03em] hover:text-[#111827]"
                >
                  Amount
                  {renderSortIcon('amount')}
                </button>
              </th>
              <th scope="col" className="px-4 py-3">
                Rule Triggered
              </th>
              <th scope="col" aria-sort={getAriaSort('severity_score')} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('severity_score')}
                  className="inline-flex items-center gap-1 uppercase tracking-[0.03em] hover:text-[#111827]"
                >
                  Severity
                  {renderSortIcon('severity_score')}
                </button>
              </th>
              <th scope="col" aria-sort={getAriaSort('review_status')} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('review_status')}
                  className="inline-flex items-center gap-1 uppercase tracking-[0.03em] hover:text-[#111827]"
                >
                  Status
                  {renderSortIcon('review_status')}
                </button>
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Dossier
              </th>
            </tr>
          </thead>

          <tbody className={`divide-y divide-[#ECEFF3] transition-opacity ${loading && totalItems > 0 ? 'opacity-60' : 'opacity-100'}`}>
            {loading && totalItems === 0 ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`skeleton-${i}`}>
                  <td colSpan={8} className="px-4 py-3.5">
                    <div className="h-5 w-full animate-pulse rounded bg-[#ECEFF3]" />
                  </td>
                </tr>
              ))
            ) : totalItems === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-[#111827]">
                    {hasActiveFilters
                      ? 'No exceptions match your active filters'
                      : 'No anomalies flagged in the current ledger'}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    {hasActiveFilters
                      ? 'Broaden your status, rule, or search query to inspect the full queue.'
                      : 'Import transactions via CSV or re-run deterministic screening to analyze the ledger.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        onResetFilters?.();
                      }}
                      className="mt-3 rounded border border-[#CBD3DF] bg-white px-3 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
                    >
                      Clear all filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pagedAnomalies.map((row) => {
                const ruleMeta = RULE_META[row.rule_type] || {
                  label: row.rule_type,
                  badgeCls: 'border-[#CBD3DF] bg-[#F8FAFC] text-[#334155]',
                };
                const statusMeta = STATUS_META[row.review_status] || STATUS_META.OPEN;
                const StatusIcon = STATUS_ICONS[row.review_status] || AlertCircle;
                const sevTier = getSeverityTier(row.severity_score);
                const isSelected = selectedId === row.anomaly_id;

                return (
                  <tr
                    key={row.anomaly_id}
                    tabIndex={0}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => onSelectAnomaly(row, filteredAndSorted)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectAnomaly(row, filteredAndSorted);
                      }
                    }}
                    className={`cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1E40AF] focus-visible:outline-offset-[-2px] ${
                      isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="font-mono font-semibold text-[#111827]">{row.tx_id}</div>
                      <div className="mt-0.5 font-mono text-xs text-[#475569]">
                        {row.invoice_no}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#111827]">
                        <span>{row.vendor_name}</span>
                        {row.vendor_is_approved === 0 && (
                          <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-xs font-semibold text-[#991B1B]">
                            Unapproved
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 whitespace-nowrap font-mono text-xs text-[#475569]">
                        {row.vendor_id} · {row.vendor_risk_tier} Risk
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 whitespace-nowrap font-medium text-[#111827]">
                        <span>{row.department}</span>
                        <span className="font-mono text-xs font-normal text-[#525E70]">
                          · {row.employee_id}
                        </span>
                      </div>
                      <div className="mt-0.5 whitespace-nowrap text-xs text-[#475569]">
                        {row.category}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[13px] font-semibold text-[#111827] tabular-nums">
                      <div>{formatCurrency(row.amount)}</div>
                      <div
                        className="mt-0.5 font-sans text-xs font-normal text-[#525E70]"
                        title={row.tx_timestamp}
                      >
                        {formatTimestamp(row.tx_timestamp)}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${ruleMeta.badgeCls}`}
                      >
                        {ruleMeta.label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0]">
                          <div
                            className={`h-full rounded-full ${sevTier.barCls}`}
                            style={{ width: `${Math.min(100, row.severity_score)}%` }}
                          />
                        </div>
                        <span className="font-mono font-semibold text-[#111827] tabular-nums">
                          {row.severity_score.toFixed(1)}
                        </span>
                        <span className={`text-xs font-medium ${sevTier.textCls}`}>
                          {sevTier.label}
                        </span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeCls}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {statusMeta.label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAnomaly(row, filteredAndSorted);
                        }}
                        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                          row.has_investigation
                            ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF] hover:bg-[#DBEAFE]'
                            : 'border-[#CBD3DF] bg-white text-[#111827] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {row.has_investigation ? (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Inspect Trace
                          </>
                        ) : (
                          <>
                            <FileSearch className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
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

      {/* Pagination Footer */}
      {totalItems > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE1E8] bg-[#F8FAFC] px-5 py-3 text-xs text-[#475569]">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              Showing <strong className="font-semibold text-[#111827]">{startIdx}–{endIdx}</strong> of{' '}
              <strong className="font-semibold text-[#111827]">{totalItems}</strong> exceptions
            </span>
            <label htmlFor="rows-per-page" className="inline-flex items-center gap-1.5">
              <span>Rows:</span>
              <select
                id="rows-per-page"
                name="rows_per_page"
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-[#CBD3DF] bg-white px-1.5 py-1 text-xs text-[#111827] focus:border-[#1E40AF] focus:outline-none"
              >
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1.5 tabular-nums">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[#CBD3DF] bg-white px-2.5 py-1 font-medium text-[#111827] hover:bg-[#ECEFF3] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <span className="px-2 font-medium text-[#111827]">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[#CBD3DF] bg-white px-2.5 py-1 font-medium text-[#111827] hover:bg-[#ECEFF3] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
