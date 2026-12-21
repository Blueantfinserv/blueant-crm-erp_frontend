export function teamDashboardTargets(memberCount: number | null, selectedEmployeeId?: number) {
  const count = selectedEmployeeId === undefined ? memberCount : 1;
  const scaled = (perMember: number) => count === null ? null : perMember * count;
  return {
    prospects: scaled(80), metLastWeek: scaled(40), notMet2: scaled(80), notMet4: scaled(80), week: scaled(40),
    meetings: { yesterday: scaled(8), today: scaled(8), thisWeek: scaled(8 * 5), last4Weeks: scaled(8 * 20) },
    clients: { today: 2, thisWeek: 10, last4Weeks: 40 },
  };
}
