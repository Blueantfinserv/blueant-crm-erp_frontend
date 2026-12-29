import type { ClientMeetingVerificationResponse } from '../../types/crm';

export const BUSINESS_START_DATE = '2026-11-28';
export const BUSINESS_CATEGORIES = [
  { key: 'sip', label: 'SIP / STP Start', color: '#2563EB' },
  { key: 'lumpsum', label: 'Lumpsum', color: '#16A34A' },
  { key: 'broker', label: 'Change of Broker', color: '#8754F7' },
  { key: 'sipStop', label: 'SIP / STP Stop', color: '#F97316' },
  { key: 'redeem', label: 'Redeem', color: '#DC2626' },
] as const;
export type BusinessCategory = typeof BUSINESS_CATEGORIES[number]['key'];
export type BusinessPeriod = 'WTD' | 'YTD';
export type BusinessEntry = { id: string; date: string; category: BusinessCategory; amount: number | null; client: string; clientCode?: string; meetingCode: string };
const normalize = (value?: string) => value?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';
const isDeduction = (category: BusinessCategory) => category === 'sipStop' || category === 'redeem';
const categoryFor = (value?: string): BusinessCategory | undefined => {
  switch (normalize(value)) {
    case 'sipstpstart': return 'sip';
    case 'sipstpstop': return 'sipStop';
    case 'lumpsumswitchchange': case 'lumpsum': return 'lumpsum';
    case 'changeofbroker': case 'brokerchange': return 'broker';
    case 'redeem': return 'redeem';
  }
};
export const businessDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function businessEntries(records: readonly ClientMeetingVerificationResponse[], employeeCode: string, today = businessDateKey(new Date())): BusinessEntry[] {
  const unique = new Map<string, ClientMeetingVerificationResponse>();
  for (const record of records) if (record.meetingCode) unique.set(record.meetingCode, record);
  const result: BusinessEntry[] = [];
  for (const [meetingCode, record] of unique) {
    const verified = record.verificationStatus ? record.verificationStatus === 'VERIFIED' : record.verifiedByPc === true || Boolean(record.verifiedBy);
    const date = (record.newMeetingDate ?? record.meetingDate)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (!employeeCode || record.assignedEmployeeCode !== employeeCode || !verified
      || record.businessGenerated?.trim().toUpperCase() !== 'YES'
      || record.meetingConducted === 'NOT_CONDUCTED'
      || !date || date < BUSINESS_START_DATE || date > today) continue;
    for (const [index, item] of (record.businessItems ?? []).entries()) {
      const category = categoryFor(item.businessType) ?? categoryFor(item.displayName);
      if (!category) continue;
      result.push({ id: `${meetingCode}:${index}`, date, category,
        amount: typeof item.amount === 'number' && Number.isFinite(item.amount)
          ? Math.abs(item.amount) * (isDeduction(category) ? -1 : 1) : null,
        client: record.clientName || record.clientCode || 'Unnamed client', clientCode: record.clientCode, meetingCode });
    }
    // Legacy category-only records still count, but no amount is invented.
    for (const type of record.businessTypes ?? []) {
      const category = categoryFor(type);
      if (category && !result.some(entry => entry.meetingCode === meetingCode && entry.category === category)) {
        result.push({ id: `${meetingCode}:${category}`, date, category, amount: null,
          client: record.clientName || record.clientCode || 'Unnamed client', clientCode: record.clientCode, meetingCode });
      }
    }
  }
  return result;
}
export function businessPeriodDates(period: BusinessPeriod, now = new Date()) {
  const start = period === 'WTD'
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7)
    : new Date(now.getFullYear(), 0, 1);
  const dates: string[] = [];
  const end = businessDateKey(now);
  while (businessDateKey(start) <= end) {
    const date = businessDateKey(start);
    if (date >= BUSINESS_START_DATE) dates.push(date);
    start.setDate(start.getDate() + 1);
  }
  return dates;
}

const dateFromKey = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

export function buildBusinessGeneratedReport(entries: readonly BusinessEntry[], today = businessDateKey(new Date())) {
  const reportEntries = [...entries];
  const periods: BusinessPeriod[] = ['WTD', 'YTD'];
  const summaries = periods.map(period => {
    const dates = new Set(businessPeriodDates(period, dateFromKey(today)));
    const periodEntries = reportEntries.filter(entry => dates.has(entry.date));
    return {
      period,
      label: period === 'WTD' ? 'Week till date' : 'Year till date',
      ...summarizeNetBusiness(periodEntries),
      entries: periodEntries,
    };
  });
  const now = dateFromKey(today);
  const months = [1, 0].map(offset => {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1, 12);
    const month = businessDateKey(date).slice(0, 7);
    return {
      month,
      label: `${date.toLocaleString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(-2)}`,
      summary: summarizeBusiness(reportEntries.filter(entry => entry.date.startsWith(month))),
    };
  });
  return { periods: summaries, months, entries: reportEntries };
}

export function businessYearlyTrend(
  entries: readonly BusinessEntry[],
  year: number,
  kind: 'business' | 'sip',
  today = businessDateKey(new Date()),
) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const monthStart = `${month}-01`;
    const monthEnd = businessDateKey(new Date(year, index + 1, 0, 12));
    const available = monthEnd >= BUSINESS_START_DATE && monthStart <= today;
    const monthEntries = entries.filter(entry => entry.date.startsWith(month));
    return {
      month,
      amount: available ? netTrendAmount(summarizeBusiness(monthEntries), kind) : null,
    };
  });
}

export function summarizeBusiness(entries: readonly BusinessEntry[]) {
  return BUSINESS_CATEGORIES.map(category => {
    const rows = entries.filter(entry => entry.category === category.key);
    return { ...category, amount: rows.reduce((paise, row) => paise + Math.round((row.amount ?? 0) * 100), 0) / 100,
      transactions: rows.length, clients: new Set(rows.map(row => row.clientCode ?? row.client)).size,
      missingAmounts: rows.filter(row => row.amount === null).length, rows };
  });
}
export function summarizeNetBusiness(entries: readonly BusinessEntry[]) {
  const categories = summarizeBusiness(entries);
  return {
    amount: categories.reduce((total, category) => total + category.amount, 0),
    complete: categories.every(category => category.missingAmounts === 0),
  };
}

// Stop and redeem amounts are already negative in the normalized entries.
export function netTrendAmount(summary: ReturnType<typeof summarizeBusiness>, kind: 'business' | 'sip'): number | null {
  const keys: readonly BusinessCategory[] = kind === 'sip' ? ['sip', 'sipStop'] : ['lumpsum', 'broker', 'redeem'];
  const categories = summary.filter(item => keys.includes(item.key));
  if (categories.length !== keys.length || categories.some(item => item.missingAmounts > 0)) return null;
  return categories.reduce((paise, item) => paise + Math.round(item.amount * 100), 0) / 100;
}
