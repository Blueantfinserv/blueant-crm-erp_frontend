const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const { buildTeamMeetingPeriodCounts, buildTeamWeeklyTrends } = loadTs('src/screens/salesTeam/teamTrendSelectors.ts', {
  'src/modules/salesManager/dashboard/meetingTrends.ts': {
    buildWeeklyTrend: (dates, ready) => ({ dates, ready }),
  },
});

test('Today counts all nine conducted pending meetings regardless of lifecycle status, but excludes older pending dates', () => {
 const records=Array.from({length:9},(_,index)=>({meetingCode:`M${index}`,meetingDate:'2026-12-21',meetingConducted:'CONDUCTED',verificationStatus:'PENDING',meetingStatus:index<5?'COMPLETED':'SCHEDULED'}));
 const trend={points:[],growth:null};
 assert.equal(buildTeamMeetingPeriodCounts(records,trend,'2026-12-21').today.value,9);
 const older=records.map((record,index)=>index<5?record:{...record,meetingDate:'2026-12-20'});
 assert.equal(buildTeamMeetingPeriodCounts(older,trend,'2026-12-21').today.value,5);
 assert.equal(buildTeamMeetingPeriodCounts(older,trend,'2026-12-21').yesterday.value,0);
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

test('meeting card includes pending only for Today and PC-verified history for other periods', () => {
  const trend = { points: [
    { month: '2026-11-23', label: 'Week 1', count: 10 },
    { month: '2026-11-30', label: 'Week 2', count: 20 },
    { month: '2026-12-07', label: 'Week 3', count: 30 },
    { month: '2026-12-14', label: 'Week 4', count: 4 },
  ], growth: null };
  const counts = buildTeamMeetingPeriodCounts([
    { meetingDate: '2026-12-17T10:00:00', verificationStatus: 'PENDING' },
    { meetingDate: '2026-12-17T13:00:00', verificationStatus: 'VERIFIED' },
    { meetingDate: '2026-12-16', verificationStatus: 'VERIFIED' },
    { meetingDate: '2026-12-16', verificationStatus: 'PENDING' },
    { meetingDate: '2026-12-01', verificationStatus: 'VERIFIED' },
    { meetingDate: '2026-12-17', verificationStatus: 'REJECTED', verifiedBy: 'PC1' },
  ], trend, '2026-12-17');

  assert.deepEqual(counts, {
    yesterday: { value: 1, error: false },
    today: { value: 2, error: false },
    thisWeek: { value: 2, error: false },
    last4Weeks: { value: 3, error: false },
  });
});

test('meeting card weekly counts remain unavailable when the shared trend history is unavailable', () => {
  const trend = { points: Array.from({ length: 12 }, (_, index) => ({
    month: `2026-${String(index + 1).padStart(2, '0')}-01`,
    label: `Week ${index + 1}`,
    count: null,
  })), growth: null };

  assert.deepEqual(buildTeamMeetingPeriodCounts(null, trend, '2026-12-17', true), {
    yesterday: { value: null, error: true },
    today: { value: null, error: true },
    thisWeek: { value: null, error: true },
    last4Weeks: { value: null, error: true },
  });
});
