import React, { useEffect, useState } from 'react';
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
} from 'recharts';
import { RULE_META, formatCurrency } from '../utils/auditFormat';

function RuleTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-md border border-[#CBD3DF] bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-[#111827]">{item.fullLabel}</p>
      <p className="mt-1 text-[#475569] tabular-nums">
        Exceptions: <span className="font-semibold text-[#111827]">{item.count}</span>
      </p>
      <p className="text-[#475569] tabular-nums">
        Exposure:{' '}
        <span className="font-semibold text-[#111827]">{formatCurrency(item.total_amount, 0)}</span>
      </p>
    </div>
  );
}

function BenfordTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const delta = (Number(row.actual_pct) - Number(row.expected_pct)).toFixed(2);
  const deltaSign = Number(delta) > 0 ? '+' : '';
  return (
    <div className="rounded-md border border-[#CBD3DF] bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-[#111827]">Leading Digit {label}</p>
      <p className="mt-1 text-[#1E40AF] tabular-nums">
        Actual: <span className="font-semibold">{row.actual_pct}%</span> ({row.count.toLocaleString()} tx)
      </p>
      <p className="text-[#B45309] tabular-nums">
        Benford Expected: <span className="font-semibold">{row.expected_pct}%</span>
      </p>
      <p className="mt-0.5 text-[#475569] tabular-nums">
        Variance:{' '}
        <span className="font-medium text-[#111827]">
          {deltaSign}
          {delta}%
        </span>
      </p>
    </div>
  );
}

export default function BenfordChart({ summary, activeRule = 'ALL', onSelectRule }) {
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsCompactViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const ruleData = (summary?.by_rule_type || []).map((r) => {
    const meta = RULE_META[r.rule_type] || {};
    return {
      ...r,
      label: meta.shortLabel || r.rule_type,
      axisLabel: isCompactViewport ? meta.compactAxisLabel || meta.shortLabel || r.rule_type : meta.shortLabel || r.rule_type,
      fullLabel: meta.label || r.rule_type,
      color: meta.chartColor || '#1E40AF',
    };
  });

  const benfordData = summary?.benfords_law || [];
  const totalTx = summary?.total_transactions || 0;

  const mad =
    benfordData.length > 0
      ? benfordData.reduce(
          (acc, pt) => acc + Math.abs(Number(pt.actual_pct) - Number(pt.expected_pct)),
          0
        ) / benfordData.length
      : null;

  const maxDeltaPoint =
    benfordData.length > 0
      ? benfordData.reduce((best, pt) => {
          const d = Math.abs(Number(pt.actual_pct) - Number(pt.expected_pct));
          return d > best.delta ? { digit: pt.digit, delta: d } : best;
        }, { digit: '1', delta: -1 })
      : null;

  const conformity =
    mad === null
      ? null
      : totalTx > 0 && totalTx < 100
      ? {
          label: `MAD ${mad.toFixed(2)}% · Small Sample (N<100)`,
          cls: 'border-[#CBD3DF] bg-[#F8FAFC] text-[#334155]',
        }
      : mad <= 1.2
      ? {
          label: `MAD ${mad.toFixed(2)}% · Conformant`,
          cls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
        }
      : mad <= 1.8
      ? {
          label: `MAD ${mad.toFixed(2)}% · Watch`,
          cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
        }
      : {
          label: `MAD ${mad.toFixed(2)}% · Skewed`,
          cls: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
        };

  return (
    <section
      aria-label="Analytical Screening Telemetry"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Left: Flagged Exceptions by Rule Type */}
      <div className="flex flex-col justify-between rounded-md border border-[#DCE1E8] bg-white p-4 xl:p-5 lg:col-span-6 xl:col-span-5">
        <div>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2 lg:min-h-[42px]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#111827]">
                Exceptions by Deterministic Rule
              </h2>
              <p className="mt-0.5 text-xs text-[#475569]">
                Select a rule pill or click a bar to filter the queue
              </p>
            </div>
            {activeRule !== 'ALL' && (
              <button
                type="button"
                onClick={() => onSelectRule?.('ALL')}
                className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#1E40AF] transition-colors hover:bg-[#DBEAFE]"
              >
                Clear rule filter
              </button>
            )}
          </div>

          <div className="h-56 w-full">
            {ruleData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD3DF] bg-[#F8FAFC] text-xs text-[#475569]">
                No screening exceptions recorded
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ruleData} margin={{ top: 8, right: 16, left: -18, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="axisLabel"
                    interval={0}
                    tick={{ fill: '#475569', fontSize: isCompactViewport ? 11 : 12, fontWeight: 500 }}
                    axisLine={{ stroke: '#CBD3DF' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<RuleTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
                  <Bar
                    dataKey="count"
                    isAnimationActive={false}
                    radius={[3, 3, 0, 0]}
                    cursor="pointer"
                    maxBarSize={42}
                    onClick={(entry) => onSelectRule?.(entry.rule_type)}
                  >
                    {ruleData.map((entry) => {
                      const isDimmed = activeRule !== 'ALL' && activeRule !== entry.rule_type;
                      return (
                        <Cell
                          key={entry.rule_type}
                          fill={entry.color}
                          fillOpacity={isDimmed ? 0.25 : 0.92}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Accessible Keyboard Rule Chips */}
        {ruleData.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1 xl:gap-1.5 border-t border-[#ECEFF3] pt-3">
            {ruleData.map((entry) => {
              const isSelected = activeRule === entry.rule_type;
              return (
                <button
                  key={entry.rule_type}
                  type="button"
                  onClick={() => onSelectRule?.(entry.rule_type)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-[#1E40AF] bg-[#EFF6FF] text-[#1E3A8A]'
                      : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#334155] hover:border-[#CBD3DF] hover:bg-[#ECEFF3]'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.color }}
                    aria-hidden="true"
                  />
                  <span>{entry.label}</span>
                  <span className="font-mono text-xs text-[#475569] tabular-nums">
                    {entry.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Benford's Law First-Digit Analysis */}
      <div className="flex flex-col justify-between rounded-md border border-[#DCE1E8] bg-white p-4 xl:p-5 lg:col-span-6 xl:col-span-7">
        <div>
          <div className="mb-3 flex flex-col gap-1.5 lg:min-h-[42px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#111827]">
                Benford&apos;s Law Distribution
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {conformity && (
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-medium tabular-nums ${conformity.cls}`}
                  >
                    {conformity.label}
                  </span>
                )}
                <span className="rounded border border-[#DCE1E8] bg-[#F8FAFC] px-2 py-0.5 font-mono text-xs font-medium text-[#334155] tabular-nums">
                  {totalTx.toLocaleString()} TX
                </span>
              </div>
            </div>
            <p className="text-xs text-[#475569]">
              Empirical first digits (1–9) vs. theoretical logarithmic curve
            </p>
          </div>

          <div className="h-56 w-full">
            {benfordData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD3DF] bg-[#F8FAFC] text-xs text-[#475569]">
                No Benford distribution computed
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={benfordData} margin={{ top: 8, right: 10, left: -14, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="digit"
                    interval={0}
                    tick={{ fill: '#475569', fontSize: 12, fontWeight: 500 }}
                    axisLine={{ stroke: '#CBD3DF' }}
                    tickLine={false}
                  />
                  <YAxis
                    unit="%"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<BenfordTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
                  <Bar
                    dataKey="actual_pct"
                    name="Actual Ledger %"
                    isAnimationActive={false}
                    fill="#1E40AF"
                    fillOpacity={0.85}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                  <Line
                    type="monotone"
                    dataKey="expected_pct"
                    name="Expected Benford %"
                    isAnimationActive={false}
                    stroke="#D97706"
                    strokeWidth={2.25}
                    dot={{ r: 3.5, fill: '#D97706', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Aligned Legend & Statistical Footnote */}
        <div className="mt-3 flex min-h-[26px] flex-wrap items-center justify-between gap-3 border-t border-[#ECEFF3] pt-3 text-xs text-[#475569]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111827]">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1E40AF]" aria-hidden="true" />
              Actual Ledger %
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111827]">
              <span className="inline-block h-0.5 w-3.5 bg-[#D97706]" aria-hidden="true" />
              Expected Benford %
            </span>
          </div>
          {maxDeltaPoint && (
            <span className="tabular-nums">
              Peak variance: Digit <strong className="font-semibold text-[#111827]">{maxDeltaPoint.digit}</strong>{' '}
              ({maxDeltaPoint.delta.toFixed(2)}%)
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
