import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

const RULE_LABELS = {
  DUPLICATE_INVOICE: 'Duplicate Invoice',
  THRESHOLD_SPLITTING: 'Threshold Split',
  SPEND_OUTLIER: 'Spend Outlier',
  OFF_HOURS_ENTRY: 'Off-Hours Entry',
};

const RULE_COLORS = {
  DUPLICATE_INVOICE: '#f59e0b',
  THRESHOLD_SPLITTING: '#f43f5e',
  SPEND_OUTLIER: '#a855f7',
  OFF_HOURS_ENTRY: '#38bdf8',
};

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val || 0);

function RuleTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-slate-100">{item.label}</p>
      <p className="mt-1 text-slate-300 tabular-nums">
        Exceptions: <span className="font-mono font-semibold text-white">{item.count}</span>
      </p>
      <p className="text-slate-300 tabular-nums">
        Exposure: <span className="font-mono font-semibold text-white">{formatCurrency(item.total_amount)}</span>
      </p>
    </div>
  );
}

function BenfordTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-slate-100">Leading Digit {label}</p>
      <p className="mt-1 text-sky-300 tabular-nums">
        Actual: <span className="font-mono font-semibold">{row.actual_pct}%</span> ({row.count} tx)
      </p>
      <p className="text-amber-300 tabular-nums">
        Expected (Benford): <span className="font-mono font-semibold">{row.expected_pct}%</span>
      </p>
    </div>
  );
}

export default function BenfordChart({ summary, onSelectRule }) {
  const ruleData = (summary?.by_rule_type || []).map((r) => ({
    ...r,
    label: RULE_LABELS[r.rule_type] || r.rule_type,
    color: RULE_COLORS[r.rule_type] || '#38bdf8',
  }));

  const benfordData = summary?.benfords_law || [];

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Flagged Exceptions by Rule Type */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 lg:col-span-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Flagged Exceptions by Rule Type</h2>
            <p className="text-xs text-slate-400">Click a bar to filter the anomaly ledger</p>
          </div>
        </div>
        <div className="h-64 w-full">
          {ruleData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No screening data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ruleData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<RuleTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                <Bar
                  dataKey="count"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => onSelectRule?.(entry.rule_type)}
                >
                  {ruleData.map((entry) => (
                    <Cell key={entry.rule_type} fill={entry.color} fillOpacity={0.9} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Right: Benford's Law Analysis */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Benford&apos;s Law First-Digit Distribution</h2>
            <p className="text-xs text-slate-400">
              Actual ledger amounts vs. theoretical Benford curve (digits 1–9)
            </p>
          </div>
          <span className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            3,000 TX SAMPLE
          </span>
        </div>
        <div className="h-64 w-full">
          {benfordData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No Benford distribution computed
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={benfordData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="digit"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<BenfordTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                <Legend
                  wrapperStyle={{ fontSize: '11px', color: '#cbd5e1' }}
                  iconSize={10}
                />
                <Bar
                  dataKey="actual_pct"
                  name="Actual %"
                  fill="#0ea5e9"
                  fillOpacity={0.85}
                  radius={[4, 4, 0, 0]}
                  barSize={26}
                />
                <Line
                  type="monotone"
                  dataKey="expected_pct"
                  name="Expected Benford %"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
}
