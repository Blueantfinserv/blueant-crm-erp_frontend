import type {
  RmTlBusinessCategoryMetric,
  RmTlBusinessTrendMonthlyPoint,
  RmTlClientAnalytics,
  RmTlSipTrendMonthlyPoint,
} from '../../api/rmTlDashboardTypes';
import type { MonthlyTrend } from '../../modules/salesManager/dashboard/meetingTrends';

export type RmTlBusinessTrend = {
  year: number;
  trend: MonthlyTrend;
  incompleteMessage: string | null;
};

type CategoryKey = 'sipStart' | 'sipStop' | 'lumpsum' | 'changeOfBroker' | 'redeem';
type SourcePoint = RmTlSipTrendMonthlyPoint | RmTlBusinessTrendMonthlyPoint;
type Category = { key: CategoryKey; sign: 1 | -1 };

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

function getMetric(point: SourcePoint | undefined, key: CategoryKey): RmTlBusinessCategoryMetric | undefined {
  if (!point) return undefined;
  switch (key) {
    case 'sipStart': return 'sipStart' in point ? point.sipStart : undefined;
    case 'sipStop': return 'sipStop' in point ? point.sipStop : undefined;
    case 'lumpsum': return 'lumpsum' in point ? point.lumpsum : undefined;
    case 'changeOfBroker': return 'changeOfBroker' in point ? point.changeOfBroker : undefined;
    case 'redeem': return 'redeem' in point ? point.redeem : undefined;
  }
}

function completeAmount(metric: RmTlBusinessCategoryMetric | undefined): metric is RmTlBusinessCategoryMetric & { amount: number } {
  return metric?.isComplete === true
    && metric.missingAmountCount === 0
    && typeof metric.amount === 'number'
    && Number.isFinite(metric.amount)
    && metric.amount >= 0;
}

function mapNetTrend(
  rows: readonly SourcePoint[] | undefined,
  categories: readonly Category[],
  year: number,
  anchorDate: string,
  title: string,
): RmTlBusinessTrend {
  const byMonth = new Map<string, SourcePoint>();
  let incomplete = !Array.isArray(rows);
  for (const point of rows ?? []) {
    const month = point.month;
    if (!month || !monthPattern.test(month) || !month.startsWith(`${year}-`) || byMonth.has(month)) {
      incomplete = true;
      continue;
    }
    byMonth.set(month, point);
  }

  const points = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const source = byMonth.get(month);
    if (!source) incomplete = true;
    const future = month > anchorDate.slice(0, 7) || source?.isFuture === true;
    const sourceMetrics = categories.map(category => getMetric(source, category.key));
    const valid = !future && sourceMetrics.every(completeAmount);
    if (!future && !valid) incomplete = true;
    const amount = valid
      ? categories.reduce((total, category, categoryIndex) => (
        total + Math.round(sourceMetrics[categoryIndex]!.amount! * 100) * category.sign
      ), 0) / 100
      : null;
    return {
      month,
      label: source?.label || new Date(year, index, 1).toLocaleString('en-US', { month: 'short' }),
      count: amount,
    };
  });

  return {
    year,
    trend: { growth: null, points },
    incompleteMessage: incomplete ? `${title} monthly data is missing or incomplete in the analytics response.` : null,
  };
}

export function rmTlSipTrend(data: RmTlClientAnalytics | undefined, year: number, anchorDate: string): RmTlBusinessTrend {
  return mapNetTrend(data?.sipTrendMonthly, [
    { key: 'sipStart', sign: 1 },
    { key: 'sipStop', sign: -1 },
  ], year, anchorDate, 'Net SIP');
}

export function rmTlBusinessTrend(data: RmTlClientAnalytics | undefined, year: number, anchorDate: string): RmTlBusinessTrend {
  return mapNetTrend(data?.businessTrendMonthly, [
    { key: 'lumpsum', sign: 1 },
    { key: 'changeOfBroker', sign: 1 },
    { key: 'redeem', sign: -1 },
  ], year, anchorDate, 'Net Business Generated');
}
