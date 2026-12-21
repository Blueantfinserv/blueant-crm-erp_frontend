const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { teamMeetingRange } = loadTs('src/screens/salesTeam/meetingPeriods.ts');
test('Yesterday is the previous calendar day across month and year boundaries', () => {
  assert.deepEqual(teamMeetingRange('yesterday', '2027-01-01'), { fromDate: '2026-12-31', toDate: '2026-12-31' });
  assert.deepEqual(teamMeetingRange('yesterday', '2026-12-16'), { fromDate: '2026-12-15', toDate: '2026-12-15' });
});
test('Conducted intervals use today, current Monday through today, and an inclusive 28-day window', () => {
  assert.deepEqual(teamMeetingRange('today', '2026-12-16'), { fromDate: '2026-12-16', toDate: '2026-12-16' });
  assert.deepEqual(teamMeetingRange('thisWeek', '2026-12-16'), { fromDate: '2026-12-14', toDate: '2026-12-16' });
  assert.deepEqual(teamMeetingRange('last4Weeks', '2026-12-16'), { fromDate: '2026-11-19', toDate: '2026-12-16' });
  assert.deepEqual(teamMeetingRange('thisWeek', '2026-12-20'), { fromDate: '2026-12-14', toDate: '2026-12-20' });
  assert.deepEqual(teamMeetingRange('thisWeek', '2026-12-21'), { fromDate: '2026-12-21', toDate: '2026-12-21' });
  assert.deepEqual(teamMeetingRange('last4Weeks', '2027-01-01'), { fromDate: '2026-12-05', toDate: '2027-01-01' });
});
