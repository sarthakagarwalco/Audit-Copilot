import React from 'react';
import { DollarSign, AlertTriangle, ShieldAlert, FileCheck2 } from 'lucide-react';

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function KpiStrip({ summary, loading }) {
  const cards = [
    {
      label: 'Total Spend Audited',
      value: summary ? formatCurrency(summary.total_spend_audited) : '—',
      sub: summary
        ? `${summary.total_transactions.toLocaleString()} transactions screened`
        : 'Loading ledger...',
      icon: DollarSign,
      accent: 'text-sky-400',
      iconBg: 'bg-sky-500/10 border-sky-500/20',
    },
    {
      label: 'Flagged Spend ($)',
      value: summary ? formatCurrency(summary.total_flagged_value) : '—',
      sub: summary
        ? `${summary.exception_rate_pct}% exception rate (${summary.exception_count} findings)`
        : 'Calculating exposure...',
      icon: AlertTriangle,
      accent: 'text-amber-400',
      iconBg: 'bg-amber-500/10 border-amber-500/20',
    },
    {
      label: 'Open Exceptions',
      value: summary ? summary.open_exceptions.toLocaleString() : '—',
      sub: summary
        ? `${summary.approved_false_positives} cleared as false positive`
        : 'Awaiting auditor review',
      icon: FileCheck2,
      accent: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10 border-emerald-500/20',
    },
    {
      label: 'Escalated Cases',
      value: summary ? summary.escalated_cases.toLocaleString() : '—',
      sub: 'Referred to Audit Lead',
      icon: ShieldAlert,
      accent: 'text-rose-400',
      iconBg: 'bg-rose-500/10 border-rose-500/20',
    },
  ];

  return (
    <section aria-label="Key Audit Metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 transition-colors hover:border-slate-700"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-400">{card.label}</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-slate-100 tabular-nums">
                  {loading && !summary ? '—' : card.value}
                </p>
              </div>
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${card.iconBg}`}>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
            </div>
            <p className="mt-2.5 text-xs text-slate-400 tabular-nums">{card.sub}</p>
          </div>
        );
      })}
    </section>
  );
}
