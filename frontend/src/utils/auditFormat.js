export const RULE_META = {
  DUPLICATE_INVOICE: {
    label: 'Duplicate Invoice',
    shortLabel: 'Duplicate',
    compactAxisLabel: 'Duplicate',
    chartColor: '#B45309',
    badgeCls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
    dotCls: 'bg-[#B45309]',
  },
  THRESHOLD_SPLITTING: {
    label: 'Threshold Splitting',
    shortLabel: 'Split Billing',
    compactAxisLabel: 'Split',
    chartColor: '#B91C1C',
    badgeCls: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
    dotCls: 'bg-[#B91C1C]',
  },
  SPEND_OUTLIER: {
    label: 'Spend Outlier',
    shortLabel: 'Spend Outlier',
    compactAxisLabel: 'Outlier',
    chartColor: '#4338CA',
    badgeCls: 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]',
    dotCls: 'bg-[#4338CA]',
  },
  OFF_HOURS_ENTRY: {
    label: 'Off-Hours Entry',
    shortLabel: 'Off-Hours',
    compactAxisLabel: 'Off-Hours',
    chartColor: '#0F766E',
    badgeCls: 'border-[#99F6E4] bg-[#F0FDFA] text-[#115E59]',
    dotCls: 'bg-[#0F766E]',
  },
};

export const STATUS_META = {
  OPEN: {
    label: 'Open',
    badgeCls: 'border-[#CBD3DF] bg-[#F8FAFC] text-[#334155]',
  },
  ESCALATED: {
    label: 'Escalated',
    badgeCls: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
  },
  APPROVED_FALSE_POSITIVE: {
    label: 'False Positive',
    badgeCls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
  },
};

export const RISK_META = {
  CRITICAL: {
    label: 'Critical',
    cls: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
  },
  HIGH: {
    label: 'High',
    cls: 'border-[#FED7AA] bg-[#FFF7ED] text-[#9A3412]',
  },
  MEDIUM: {
    label: 'Medium',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  },
  LOW: {
    label: 'Low',
    cls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
  },
};

export function formatCurrency(value, decimals = 2) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value) || 0);
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date) + ' UTC';
}

export function getSeverityTier(score) {
  const num = Number(score) || 0;
  if (num >= 85) {
    return { label: 'Critical', barCls: 'bg-[#B91C1C]', textCls: 'text-[#991B1B]' };
  }
  if (num >= 70) {
    return { label: 'High', barCls: 'bg-[#B45309]', textCls: 'text-[#92400E]' };
  }
  return { label: 'Elevated', barCls: 'bg-[#1E40AF]', textCls: 'text-[#1E3A8A]' };
}

export function extractClauseNumber(clauseText) {
  if (!clauseText) return '';
  const match = String(clauseText).match(/Section\s+\d+(?:\.\d+)?/i);
  return match ? match[0] : clauseText;
}

export function stripSectionPrefix(header) {
  if (!header) return '';
  return String(header).replace(/^Section\s+\d+(?:\.\d+)?\s*[-–—:]\s*/i, '').trim() || header;
}

export function splitInlineCodeParts(text) {
  return String(text || '')
    .split(/(`[^`]+`)/g)
    .map((part) =>
      part.startsWith('`') && part.endsWith('`') && part.length >= 2
        ? { isCode: true, text: part.slice(1, -1) }
        : { isCode: false, text: part }
    );
}
