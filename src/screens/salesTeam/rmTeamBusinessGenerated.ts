import {
  businessDateKey,
  businessYearlyTrend,
  buildBusinessGeneratedReport,
  type BusinessEntry,
  type BusinessPeriod,
} from '../dashboard/businessGenerated';
import { businessTargets, cumulativeBusinessTargets, type TargetRole } from '../dashboard/dashboardTargets';

export type RmTlBusinessMemberEntries = {
  role: TargetRole;
  entries: readonly BusinessEntry[];
};
type BusinessTargetValues = { sip: number | null; lumpsum: number | null };
type PeriodTargets = Record<BusinessPeriod, BusinessTargetValues>;

export type RmTlBusinessGeneratedModel = {
  periods: ReturnType<typeof buildBusinessGeneratedReport>['periods'];
  entries: BusinessEntry[];
  ready: boolean;
  loading: boolean;
  error: string | null;
  monthlyTrend: ReturnType<typeof businessYearlyTrend>;
  sipMonthlyTrend: ReturnType<typeof businessYearlyTrend>;
  targets: PeriodTargets;
  retry: () => void;
};

function sumTargets(groups: readonly RmTlBusinessMemberEntries[], period: BusinessPeriod, today: string): BusinessTargetValues {
  const now = new Date(`${today}T12:00:00`);
  let sip = 0;
  let lumpsum = 0;
  for (const group of groups) {
    const target = period === 'WTD'
      ? cumulativeBusinessTargets(group.role, group.entries, now)
      : businessTargets(group.role, period);
    if (target.sip === null || target.lumpsum === null) return { sip: null, lumpsum: null };
    sip += target.sip;
    lumpsum += target.lumpsum;
  }
  return {
    sip: Math.round(sip * 100) / 100,
    lumpsum: Math.round(lumpsum * 100) / 100,
  };
}

export function buildRmTeamBusinessGenerated(
  groups: readonly RmTlBusinessMemberEntries[],
  ready: boolean,
  loading: boolean,
  error: string | null,
  retry: () => void,
  today = businessDateKey(new Date()),
): RmTlBusinessGeneratedModel {
  const uniqueEntries = new Map<string, BusinessEntry>();
  for (const group of groups) {
    for (const entry of group.entries) {
      if (!uniqueEntries.has(entry.id)) uniqueEntries.set(entry.id, entry);
    }
  }
  const entries = [...uniqueEntries.values()];
  const report = buildBusinessGeneratedReport(entries, today);
  const year = Number(today.slice(0, 4));

  return {
    periods: report.periods,
    entries,
    ready,
    loading,
    error,
    monthlyTrend: businessYearlyTrend(entries, year, 'business', today),
    sipMonthlyTrend: businessYearlyTrend(entries, year, 'sip', today),
    targets: {
      WTD: sumTargets(groups, 'WTD', today),
      YTD: sumTargets(groups, 'YTD', today),
    },
    retry,
  };
}
