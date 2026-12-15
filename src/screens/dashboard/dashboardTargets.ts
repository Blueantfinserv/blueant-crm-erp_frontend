import type { BusinessPeriod } from './businessGenerated';
import { BUSINESS_START_DATE, businessDateKey, netTrendAmount, summarizeBusiness, type BusinessEntry } from './businessGenerated';

const targets = {
  RELATIONSHIP_MANAGER: {
    business: { WTD: [25000, 500000], YTD: [1200000, 2500000] },
    meetings: [5, 25, 100],
  },
  SALES_COORDINATOR: {
    business: { WTD: [15000, 200000], YTD: [500000, 10000000] },
    meetings: [25, 125, 500],
  },
} as const;
export type TargetRole = keyof typeof targets;
export function businessTargets(role: TargetRole, period: BusinessPeriod) {
  const [sip, lumpsum] = targets[role].business[period];
  return { sip, lumpsum };
}
export const meetingTargets = (role: TargetRole) => targets[role].meetings;

// Only completed weeks contribute debt. Surplus clears debt but never buys
// credit against a later week's base target. The ledger begins on the shared business start date.
export function cumulativeBusinessTargets(role: TargetRole, entries: readonly BusinessEntry[], now = new Date()) {
  const base = businessTargets(role, 'WTD');
  const currentMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
  const start = new Date(`${BUSINESS_START_DATE}T00:00:00`);
  const weeks = new Map<string, BusinessEntry[]>();
  for (const entry of entries) {
    if (entry.date < businessDateKey(start) || entry.date >= businessDateKey(currentMonday)) continue;
    const date = new Date(`${entry.date}T12:00:00`);
    date.setDate(date.getDate() - (date.getDay() + 6) % 7);
    const key = businessDateKey(date);
    const rows = weeks.get(key) ?? [];
    rows.push(entry);
    weeks.set(key, rows);
  }
  let sip: number | null = 0;
  let lumpsum: number | null = 0;
  // The first partial week counts once; earlier days do not contribute.
  while (start < currentMonday) {
    const monday = new Date(start);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const summary = summarizeBusiness(weeks.get(businessDateKey(monday)) ?? []);
    const sipDone = netTrendAmount(summary, 'sip');
    const lumpsumDone = netTrendAmount(summary, 'business');
    sip = sip === null || sipDone === null ? null : Math.max(0, Math.round((sip + base.sip - sipDone) * 100) / 100);
    lumpsum = lumpsum === null || lumpsumDone === null ? null : Math.max(0, Math.round((lumpsum + base.lumpsum - lumpsumDone) * 100) / 100);
    start.setTime(monday.getTime());
    start.setDate(start.getDate() + 7);
  }
  return { sip: sip === null ? null : sip + base.sip, lumpsum: lumpsum === null ? null : lumpsum + base.lumpsum };
}
