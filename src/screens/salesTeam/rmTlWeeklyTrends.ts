import type { RmTlAnalyticsBucket, RmTlBusinessCategoryMetric, RmTlClientAnalytics } from '../../api/rmTlDashboardTypes';
import type { MonthlyTrend } from '../../modules/salesManager/dashboard/meetingTrends';

const analyticsLaunchDate = '2026-11-04';

export function calendarYearWeeks(year: number, firstWeekEnd?: string) {
  const weeks: Array<{startDate: string; endDate: string; label: string}> = [];
  const current = new Date(Date.UTC(year, 0, 1));
  const last = `${year}-12-31`;
  while (current.getUTCFullYear() === year) {
    const startDate = current.toISOString().slice(0, 10);
    const end = new Date(current);
    if (weeks.length === 0 && firstWeekEnd) end.setTime(new Date(`${firstWeekEnd}T12:00:00Z`).getTime());
    else end.setUTCDate(end.getUTCDate() + (weeks.length === 0 ? (7 - end.getUTCDay()) % 7 : 6));
    const endDate = end.toISOString().slice(0, 10) > last ? last : end.toISOString().slice(0, 10);
    weeks.push({startDate, endDate, label: `Week ${weeks.length + 1}`});
    current.setTime(new Date(`${endDate}T12:00:00Z`).getTime());
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return weeks;
}

const validCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
function netAmount(terms: Array<[RmTlBusinessCategoryMetric | undefined, number]>) {
  // New API: numeric completeness and historical coverage are independent.
  // Plot complete observed amounts regardless of older unverified history.
  // A missing amount must remain unavailable, never zero.
  if (terms.some(([metric]) => !metric || (metric.amountsComplete ?? metric.isComplete) !== true
    || metric.missingAmountCount !== 0 || typeof metric.amount !== 'number' || !Number.isFinite(metric.amount) || metric.amount < 0)) return null;
  return terms.reduce((sum, [metric, sign]) => sum + Math.round(metric!.amount! * 100) * sign, 0) / 100;
}

export function buildRmTlWeeklyTrends(data: RmTlClientAnalytics | undefined, today: string) {
  const year = Number(today.slice(0, 4));
  const first = `${year}-01-01`, last = `${year}-12-31`;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const firstBucket = data?.buckets?.find(bucket => bucket.startDate && bucket.endDate
    && datePattern.test(bucket.startDate) && datePattern.test(bucket.endDate)
    && bucket.startDate <= first && bucket.endDate >= first
    && Date.parse(`${bucket.endDate}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`) <= 6 * 86400000);
  const weeks = calendarYearWeeks(year, firstBucket?.endDate);
  const expected = new Map(weeks.map(week => [week.startDate, week]));
  const buckets = new Map<string, RmTlAnalyticsBucket>();
  const duplicates = new Set<string>();
  let invalid = false;
  for (const bucket of data?.buckets ?? []) {
    const startDate = bucket.startDate && bucket.startDate < first ? first : bucket.startDate;
    const endDate = bucket.endDate && bucket.endDate > last ? last : bucket.endDate;
    const week = startDate ? expected.get(startDate) : undefined;
    if (!week || endDate !== week.endDate) { invalid = true; continue; }
    if (buckets.has(week.startDate)) { duplicates.add(week.startDate); invalid = true; }
    buckets.set(week.startDate, bucket);
  }
  const series = (value: (bucket: RmTlAnalyticsBucket) => number | null): MonthlyTrend => ({growth: null,
    points: weeks.map(week => {
      const bucket = buckets.get(week.startDate);
      return {month: week.startDate, ...week, count: week.startDate > today || !bucket || bucket.isFuture || duplicates.has(week.startDate) ? null : value(bucket)};
    }),
  });
  // Preserve the existing Client Created chart's converted-prospect metric.
  const clients = series(bucket => validCount(bucket.convertedLeads?.count) ? bucket.convertedLeads.count : null);
  const meetings = series(bucket => validCount(bucket.meetingsConducted?.clientMeetingsConducted) ? bucket.meetingsConducted.clientMeetingsConducted : null);
  const sip = series(bucket => netAmount([[bucket.sipStart, 1], [bucket.sipStop, -1]]));
  const business = series(bucket => netAmount([[bucket.lumpsum, 1], [bucket.changeOfBroker, 1], [bucket.redeem, -1]]));
  const isLiveWeek = (week: {startDate: string; endDate: string}) => week.endDate >= analyticsLaunchDate
    && week.startDate <= today && !buckets.get(week.startDate)?.isFuture;
  const hasIncompleteAmounts = (keys: Array<'sipStart' | 'sipStop' | 'lumpsum' | 'changeOfBroker' | 'redeem'>) =>
    weeks.some(week => {
      if (!isLiveWeek(week)) return false;
      const bucket = buckets.get(week.startDate);
      return !bucket || duplicates.has(week.startDate) || keys.some(key => {
        const metric = bucket[key];
        return !metric || (metric.amountsComplete ?? metric.isComplete) !== true || metric.missingAmountCount !== 0;
      });
    });
  const hasMissingTrendPoints = (trend: MonthlyTrend) => trend.points.some(point =>
    point.endDate! >= analyticsLaunchDate && point.startDate! <= today && point.count === null);
  const warnings = {
    clients: data && (invalid || hasMissingTrendPoints(clients)) ? 'Some weekly data is missing or incomplete.' : undefined,
    meetings: data && (invalid || hasMissingTrendPoints(meetings)) ? 'Some weekly data is missing or incomplete.' : undefined,
    sip: data && (invalid || hasIncompleteAmounts(['sipStart', 'sipStop'])) ? 'Some weekly data is missing or incomplete.' : undefined,
    business: data && (invalid || hasIncompleteAmounts(['lumpsum', 'changeOfBroker', 'redeem'])) ? 'Some weekly data is missing or incomplete.' : undefined,
  };
  return {clients, meetings, sip, business, warnings};
}
