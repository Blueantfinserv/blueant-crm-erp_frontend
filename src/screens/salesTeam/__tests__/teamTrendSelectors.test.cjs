const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const { buildTeamWeeklyTrends } = loadTs('src/screens/salesTeam/teamTrendSelectors.ts', {
  'src/modules/salesManager/dashboard/meetingTrends.ts': {
    buildWeeklyTrend: (dates, ready) => ({ dates, ready }),
  },
});

test('team weekly trends deduplicate converted clients across managers and use conducted history', () => {
  const result = buildTeamWeeklyTrends([
    { meetingCode: 'M1', meetingDate: '2026-11-12' },
    { meetingCode: 'M2', meetingDate: '2026-12-12' },
  ], [
    { leadId: 1, leadStatus: 'CONVERTED', clientCreatedDate: '2026-11-10' },
    { leadId: 1, leadStatus: 'CONVERTED', clientCreatedDate: '2026-11-10' },
    { leadId: 2, leadStatus: 'ALREADY_CLIENT', clientCreatedDate: '2026-12-15' },
    { leadId: 3, leadStatus: 'ASSIGNED', clientCreatedDate: '2026-12-01' },
  ], new Date(2026, 11, 16));

  assert.deepEqual(result.clients, { dates: ['2026-11-10', '2026-12-15'], ready: true });
  assert.deepEqual(result.meetings, { dates: ['2026-11-12', '2026-12-12'], ready: true });
});

test('team trend data stays unavailable until both complete sources load', () => {
  const result = buildTeamWeeklyTrends(null, null, new Date(2026, 11, 16));
  assert.deepEqual(result.clients, { dates: [], ready: false });
  assert.deepEqual(result.meetings, { dates: [], ready: false });
});
