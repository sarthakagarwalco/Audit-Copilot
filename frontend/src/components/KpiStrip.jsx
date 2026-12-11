import React from 'react';
import { formatCurrency } from '../utils/auditFormat';

export default function KpiStrip({ summary, loading, activeStatus, onSelectStatus }) {
  const totalExceptions = summary?.exception_count || 0;
  const openCount = summary?.open_exceptions || 0;
  const escalatedCount = summary?.escalated_cases || 0;
  const clearedCount = summary?.approved_false_positives || 0;

  const openPct = totalExceptions > 0 ? (openCount / totalExceptions) * 100 : 0;
  const escalatedPct = totalExceptions > 0 ? (escalatedCount / totalExceptions) * 100 : 0;
  const clearedPct = totalExceptions > 0 ? (clearedCount / totalExceptions) * 100 : 0;

  const isLoadingInitial = loading && !summary;

  return (
    <section
      aria-label="Executive Audit Telemetry"
      className="overflow-hidden rounded-md border border-[#DCE1E8] bg-white"
    >
      <div className="grid grid-cols-1 divide-y divide-[#DCE1E8] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-12 lg:divide-x">
        {/* Primary Lead Metric: Flagged Exposure */}
        <div className="flex flex-col p-4 sm:border-b sm:border-r sm:border-[#DCE1E8] xl:p-5 lg:col-span-4 lg:border-b-0 lg:border-r-0">
          <div className="flex min-h-[26px] items-center justify-between gap-2">
            <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
              Flagged Exposure
            </span>
            {summary && (
              <span className="whitespace-nowrap text-xs font-medium text-[#525E70] tabular-nums">
                {summary.exception_rate_pct}% of volume
              </span>
            )}
          </div>

          {isLoadingInitial ? (
            <div className="mt-3 h-8 w-40 animate-pulse rounded bg-[#ECEFF3]" />
          ) : (
            <p className="mt-2.5 text-[1.875rem] font-bold leading-none tracking-[-0.025em] text-[#111827] tabular-nums">
              {summary ? formatCurrency(summary.total_flagged_value, 0) : '—'}
            </p>
          )}

          <div className="mt-auto pt-3.5">
            <div
              className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#ECEFF3]"
              role="img"
              aria-label={`Triage progress: ${openCount} open, ${escalatedCount} escalated, ${clearedCount} false positive`}
            >
              <div
                className="bg-[#64748B] transition-all duration-200"
                style={{ width: `${openPct}%` }}
              />
              <div
                className="bg-[#B91C1C] transition-all duration-200"
                style={{ width: `${escalatedPct}%` }}
              />
              <div
                className="bg-[#047857] transition-all duration-200"
                style={{ width: `${clearedPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-[#475569] tabular-nums">
              {summary
                ? `${totalExceptions.toLocaleString()} findings · ${openCount} open · ${escalatedCount} escalated · ${clearedCount} cleared`
                : 'Computing exposure metrics...'}
            </p>
          </div>
        </div>

        {/* Clickable Queue Segment: Open Exceptions */}
        <button
          type="button"
          onClick={() => onSelectStatus?.(activeStatus === 'OPEN' ? 'ALL' : 'OPEN')}
          aria-pressed={activeStatus === 'OPEN'}
          className={`group flex flex-col p-4 text-left transition-colors sm:border-b sm:border-[#DCE1E8] xl:p-5 lg:col-span-3 lg:border-b-0 ${
            activeStatus === 'OPEN'
              ? 'bg-[#EFF6FF] shadow-[inset_0_-2px_0_0_#1E40AF]'
              : 'bg-white hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex min-h-[26px] w-full items-center justify-between gap-2">
            <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
              Open Queue
            </span>
            <span
              className={`rounded border px-2 py-0.5 text-xs font-medium transition-opacity ${
                activeStatus === 'OPEN'
                  ? 'border-[#BFDBFE] bg-white text-[#1E40AF] opacity-100'
                  : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#475569] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
              }`}
            >
              {activeStatus === 'OPEN' ? 'Filtered' : 'Filter'}
            </span>
          </div>
          {isLoadingInitial ? (
            <div className="mt-3 h-7 w-20 animate-pulse rounded bg-[#ECEFF3]" />
          ) : (
            <p className="mt-2.5 text-2xl font-semibold leading-none tracking-tight text-[#111827] tabular-nums">
              {summary ? openCount.toLocaleString() : '—'}
            </p>
          )}
          <p className="mt-auto pt-3 text-xs text-[#475569] tabular-nums">
            {summary
              ? `${clearedCount.toLocaleString()} cleared false positive`
              : 'Awaiting auditor triage'}
          </p>
        </button>

        {/* Clickable Queue Segment: Escalated Cases */}
        <button
          type="button"
          onClick={() => onSelectStatus?.(activeStatus === 'ESCALATED' ? 'ALL' : 'ESCALATED')}
          aria-pressed={activeStatus === 'ESCALATED'}
          className={`group flex flex-col p-4 text-left transition-colors sm:border-r sm:border-[#DCE1E8] xl:p-5 lg:col-span-2 lg:border-r-0 ${
            activeStatus === 'ESCALATED'
              ? 'bg-[#FEF2F2] shadow-[inset_0_-2px_0_0_#B91C1C]'
              : 'bg-white hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex min-h-[26px] w-full items-center justify-between gap-2">
            <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
              Escalated
            </span>
            <span
              className={`rounded border px-2 py-0.5 text-xs font-medium transition-opacity ${
                activeStatus === 'ESCALATED'
                  ? 'border-[#FECACA] bg-white text-[#991B1B] opacity-100'
                  : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#475569] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
              }`}
            >
              {activeStatus === 'ESCALATED' ? 'Filtered' : 'Filter'}
            </span>
          </div>
          {isLoadingInitial ? (
            <div className="mt-3 h-7 w-16 animate-pulse rounded bg-[#ECEFF3]" />
          ) : (
            <p className="mt-2.5 text-2xl font-semibold leading-none tracking-tight text-[#991B1B] tabular-nums">
              {summary ? escalatedCount.toLocaleString() : '—'}
            </p>
          )}
          <p className="mt-auto pt-3 text-xs text-[#475569]">Referred to Audit Lead</p>
        </button>

        {/* Ledger Scope: Total Spend Audited */}
        <div className="flex flex-col p-4 xl:p-5 lg:col-span-3">
          <div className="flex min-h-[26px] items-center justify-between gap-2">
            <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.04em] text-[#475569]">
              Ledger Screened
            </span>
            {summary?.departments && (
              <span className="whitespace-nowrap text-xs font-medium text-[#525E70] tabular-nums">
                {summary.departments.length} depts
              </span>
            )}
          </div>
          {isLoadingInitial ? (
            <div className="mt-3 h-7 w-32 animate-pulse rounded bg-[#ECEFF3]" />
          ) : (
            <p className="mt-2.5 text-2xl font-semibold leading-none tracking-tight text-[#111827] tabular-nums">
              {summary ? formatCurrency(summary.total_spend_audited, 0) : '—'}
            </p>
          )}
          <p className="mt-auto pt-3 text-xs text-[#475569] tabular-nums">
            {summary
              ? `${summary.total_transactions.toLocaleString()} transactions indexed`
              : 'Loading ledger...'}
          </p>
        </div>
      </div>
    </section>
  );
}
