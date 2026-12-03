import type { BusinessPeriod } from './businessGenerated';

const targets = {
  RELATIONSHIP_MANAGER: {
    business: { Today: [10000, 200000], 'This Week': [50000, 1000000], 'This Month': [200000, 4000000] },
    meetings: [5, 25, 100],
  },
  SALES_COORDINATOR: {
    business: { Today: [5000, 40000], 'This Week': [25000, 200000], 'This Month': [100000, 800000] },
    meetings: [25, 125, 500],
  },
} as const;
export type TargetRole = keyof typeof targets;
export function businessTargets(role: TargetRole, period: BusinessPeriod) {
  const [sip, lumpsum] = targets[role].business[period];
  return { sip, lumpsum };
}
export const meetingTargets = (role: TargetRole) => targets[role].meetings;
