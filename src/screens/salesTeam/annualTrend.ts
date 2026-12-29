import type { MonthlyTrend } from '../../modules/salesManager/dashboard/meetingTrends';

type MonthValue = { month?: string; count?: number | null; amount?: number | null };

export function calendarYearTrend(rows: readonly MonthValue[] | undefined, year: number, field: 'count' | 'amount' = 'count'): MonthlyTrend {
  const values = new Map<string, number>();
  for (const row of rows ?? []) {
    const month = row.month?.match(/^(\d{4})-(0[1-9]|1[0-2])(?:$|-)/)?.[0].slice(0, 7);
    const value = row[field];
    if (month?.startsWith(`${year}-`) && typeof value === 'number' && Number.isFinite(value)) values.set(month, value);
  }
  return { growth: null, points: Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    return { month, label: new Date(year, index, 1).toLocaleString('en-US', { month: 'short' }), count: values.get(month) ?? null };
  }) };
}

export function hasCompleteCalendarYearTrend(rows: readonly MonthValue[] | undefined, year: number): boolean {
  const months = new Set((rows ?? []).flatMap(row => {
    const month = row.month?.match(/^(\d{4})-(0[1-9]|1[0-2])(?:$|-)/)?.[0].slice(0, 7);
    return month?.startsWith(`${year}-`) && typeof row.count === 'number'
      && Number.isFinite(row.count) && row.count >= 0 ? [month] : [];
  }));
  return months.size === 12;
}
