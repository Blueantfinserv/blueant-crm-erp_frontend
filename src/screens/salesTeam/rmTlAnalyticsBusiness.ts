import type { RmTlClientAnalytics } from '../../api/rmTlDashboardTypes';
import type { BusinessEntry, BusinessPeriod } from '../dashboard/businessGenerated';

const categories = ['sipStart', 'lumpsum', 'changeOfBroker', 'sipStop', 'redeem'] as const;

/** Amounts are category magnitudes; deductions are applied exactly once. */
export function rmTlAnalyticsBusiness(data: RmTlClientAnalytics | undefined, error: string | null) {
  const periods = (['WTD', 'YTD'] as const).map((period: BusinessPeriod) => {
    const source = period === 'WTD' ? data?.businessGenerated?.wtd : data?.businessGenerated?.ytd;
    const complete = Boolean(source && source.dataPeriodStarted !== false && categories.every(key => {
      const metric = source[key];
      return metric?.isComplete === true && metric.missingAmountCount === 0
        && typeof metric.amount === 'number' && Number.isFinite(metric.amount) && metric.amount >= 0;
    }));
    const paise = complete ? categories.reduce((sum, key) => sum + Math.round(source![key]!.amount! * 100)
      * (key === 'sipStop' || key === 'redeem' ? -1 : 1), 0) : 0;
    return { period, label: period === 'WTD' ? 'Week till date' : 'Year till date',
      amount: paise / 100, complete, entries: [] as BusinessEntry[] };
  });
  return {
    periods,
    entries: [] as BusinessEntry[],
    ready: Boolean(data?.businessGenerated) && !error,
    error: error ?? (data && !data.businessGenerated ? 'Business Generated is missing from the analytics response.'
      : data?.businessGenerated && periods.some(period => !period.complete)
        ? 'Business amounts are incomplete or unavailable for one or more periods.' : null),
  };
}
