// Four target weeks per month; the remaining days stay at the full monthly target.
export function clientCreationTargets(dayOfMonth: number, memberCount: number | null = 1) {
  const week = Math.min(4, Math.ceil(dayOfMonth / 7));
  const monthly = memberCount === null ? undefined : memberCount * 2;
  return {
    thisWeek: monthly === undefined ? undefined : Math.ceil(monthly * week / 4),
    thisMonth: monthly,
    lastMonth: monthly,
  };
}
