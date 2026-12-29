export type MeetingFollowUpOption = { label: string; value: string; detail: string };

const FOLLOW_UP_OFFSETS: ReadonlyArray<readonly [string, number, number?]> = [
  ['Tomorrow', 1],
  ['Day After Tomorrow', 2],
  ['After 3 days', 3],
  ['After 5 days', 5],
  ['After 8 days', 8],
  ['After 14 days', 14],
  ['After 1 Month', 0, 1],
  ['After 2 months', 0, 2],
];

const localDate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function addCalendarMonths(date: Date, months: number) {
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
}

export function getMeetingFollowUpOptions(now = new Date()): MeetingFollowUpOption[] {
  return FOLLOW_UP_OFFSETS.map(([label, days, months]) => {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    if (months !== undefined) addCalendarMonths(date, months);
    else date.setDate(date.getDate() + days);
    return {
      label,
      value: localDate(date),
      detail: new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', weekday: 'long' }).format(date),
    };
  });
}
