import type { RmTlClientAnalytics } from '../../api/rmTlDashboardTypes';
import { calendarYearTrend } from './annualTrend';

export function rmTlMeetingTrend(data: RmTlClientAnalytics | undefined, today: string, error: string | null) {
  const year = Number(today.slice(0, 4));
  const source = data?.meetingConductedTrendMonthly;
  const seen = new Set<string>();
  let incomplete = !Array.isArray(source);
  const rows = (source ?? []).flatMap(point => {
    const month = point.month;
    if (!month || !new RegExp(`^${year}-(0[1-9]|1[0-2])$`).test(month) || seen.has(month)) {
      incomplete = true;
      return [];
    }
    seen.add(month);
    const future = month > today.slice(0, 7);
    const count = point.distinctClientMeetings;
    const valid = typeof count === 'number' && Number.isSafeInteger(count) && count >= 0;
    if (!future && (point.isFuture === true || !valid)) incomplete = true;
    return [{ month, count: future || point.isFuture === true || !valid ? null : count }];
  });
  if (seen.size !== 12) incomplete = true;
  return {
    trend: calendarYearTrend(error ? undefined : rows, year),
    error: error ?? (data && incomplete ? 'Client meeting monthly trend is incomplete in the analytics response.' : undefined),
  };
}
