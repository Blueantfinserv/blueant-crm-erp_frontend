export function getNotConductedFollowUp(role?: string, now = new Date()) {
  const saturday = role === 'SALES_COORDINATOR';
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  const days = saturday ? ((6 - date.getDay() + 7) % 7 || 7) : 1;
  date.setDate(date.getDate() + days);
  return {
    label: saturday ? 'Coming Saturday' : 'Tomorrow',
    value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
    detail: new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', weekday: 'long' }).format(date),
  };
}
