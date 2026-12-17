const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { teamTaskBuckets, teamCalendarDate } = loadTs('src/screens/salesTeam/taskSelectors.ts');
const now = new Date('2026-12-16T10:00:00+05:30');
const ids = records => records.map(record => record.leadId);
test('SM dates: today, non-overdue pending, strict 15-day overdue boundary and missing dates', () => {
  const result = teamTaskBuckets([
    { leadId: 1, assignmentDate: '2026-12-15', nextFollowupDate: '2026-12-16' },
    { leadId: 2, assignmentDate: '2026-12-01', nextFollowupDate: '2026-12-15' },
    { leadId: 3, assignmentDate: '2026-11-30', nextFollowupDate: '2026-12-15' },
    { leadId: 4 },
    { leadId: 5, assignmentDate: '2026-12-10', nextFollowupDate: '2026-12-17' },
    { leadId: 6, assignmentDate: '2026-10-24', lastUpdatedDate: '2026-12-12' },
  ], now);
  assert.deepEqual(ids(result.today), [1]); assert.deepEqual(ids(result.pending), [2, 4]); assert.deepEqual(ids(result.overdue), [3, 6]);
});
test('Active meetings replace lead tasks and use last verified date instead of generic update', () => {
  const result = teamTaskBuckets([
    { leadId: 1, assignmentDate: '2026-10-01', lastVerifiedDate: '2026-12-10', activeMeetingCode: 'M1', activeMeetingStatus: 'SCHEDULED', activeMeetingTitle: '2nd Meeting', dueDate: '2026-12-15' },
    { leadId: 2, assignmentDate: '2026-12-10', lastVerifiedDate: '2026-11-30', lastUpdatedDate: '2026-12-16', activeMeetingCode: 'M2', activeMeetingStatus: 'SCHEDULED', activeMeetingTitle: '3rd Meeting', dueDate: '2026-12-15' },
    { leadId: 3, assignmentDate: '2026-10-01', lastVerifiedDate: '2026-12-10', nextFollowupDate: '2026-12-15' },
  ], now);
  assert.deepEqual(ids(result.pending), [1]); assert.equal(result.pending[0].meetingCode, 'M1');
  assert.deepEqual(ids(result.overdue), [2, 3]); assert.equal(result.overdue[1].taskType, 'LEAD_TASK');
});
test('Excluded statuses, duplicate prospects, intro and rescheduled follow SM behavior', () => {
  const result = teamTaskBuckets([
    ...['CONVERTED', 'ALREADY_CLIENT', 'REMOVED', 'NOT_INTERESTED'].map((leadStatus, i) => ({ leadId: i + 1, leadStatus, assignmentDate: '2026-10-01' })),
    { leadId: 5, assignmentDate: '2026-12-10', nextFollowupDate: '2026-12-15', activeMeetingCode: 'I', activeMeetingStatus: 'SCHEDULED', activeMeetingTitle: 'Intro Meeting' },
    { leadId: 5, assignmentDate: '2026-10-01' },
    { leadId: 6, assignmentDate: '2026-12-10', nextFollowupDate: '2026-12-15', activeMeetingCode: 'R', activeMeetingStatus: 'RESCHEDULED', activeMeetingTitle: '2nd Meeting' },
  ], now);
  assert.equal(result.all.length, 6); assert.deepEqual(ids(result.pending), [5, 6]); assert.deepEqual(result.overdue, []);
  assert.ok(result.pending.every(record => record.taskType === 'LEAD_TASK'));
});
test('IST day and SM today/overdue overlap are preserved', () => {
  const instant = new Date('2026-12-15T20:00:00Z');
  assert.equal(teamCalendarDate(instant), '2026-12-16');
  const result = teamTaskBuckets([{ leadId: 1, assignmentDate: '2026-10-01', nextFollowupDate: '2026-12-16' }], instant);
  assert.deepEqual(ids(result.today), [1]); assert.deepEqual(ids(result.overdue), [1]); assert.deepEqual(result.pending, []);
});

test('Previous-week boundaries follow IST Monday-Sunday, including Sunday and year rollover',()=>{
 const {previousTeamWeek}=loadTs('src/screens/salesTeam/taskSelectors.ts');
 assert.deepEqual(previousTeamWeek('2026-12-16'),{start:'2026-12-07',end:'2026-12-13'});
 assert.deepEqual(previousTeamWeek('2026-12-20'),{start:'2026-12-07',end:'2026-12-13'});
 assert.deepEqual(previousTeamWeek('2026-12-21'),{start:'2026-12-14',end:'2026-12-20'});
 assert.deepEqual(previousTeamWeek('2027-01-01'),{start:'2026-12-21',end:'2026-12-27'});
});

test('This Week excludes only last-week updated prospects with a conducted indicator, inclusive of both boundaries', () => {
  const result = teamTaskBuckets([
    { leadId: 1, lastUpdatedDate: '2026-12-07', completedMeetingsCount: 1, nextFollowupDate: '2099-01-01' },
    { leadId: 2, lastUpdatedDate: '2026-12-13 23:59:59', completedMeetingsCount: 3 },
    { leadId: 3, lastUpdatedDate: '2026-12-06', completedMeetingsCount: 1 },
    { leadId: 4, lastUpdatedDate: '2026-12-14', completedMeetingsCount: 1 },
    { leadId: 5, lastUpdatedDate: '2026-12-12', completedMeetingsCount: 0 },
    { leadId: 6, lastUpdatedDate: '2026-12-12', meetingConducted: 'NOT_CONDUCTED', completedMeetingsCount: 2 },
    { leadId: 7, lastUpdatedDate: '2026-12-12', meetingConducted: 'CONDUCTED' },
    { leadId: 8, lastMeetingDate: '2026-12-12', completedMeetingsCount: 2 },
    { leadId: 9, lastUpdatedDate: '2026-12-12' },
    { leadId: 10, lastUpdatedDate: '2026-12-05', completedMeetingsCount: 1, nextFollowupDate: '2026-12-01' },
  ], now);
  assert.deepEqual(ids(result.week), [3, 4, 5, 6, 8, 9, 10]);
  assert.deepEqual(ids(result.metLastWeek), [1, 2, 7]);
});

test('80 eligible leads minus 37 last-week updated conducted prospects gives 43 unique This Week tasks', () => {
  const prospects = Array.from({ length: 80 }, (_, index) => ({ leadId: index + 1, completedMeetingsCount: 1, lastUpdatedDate: index < 37 ? '2026-12-10' : '2026-12-05', nextFollowupDate: index % 2 ? '2026-12-20' : '2026-12-01' }));
  const result = teamTaskBuckets([...prospects, prospects[79]], now);
  assert.equal(result.metLastWeek.length, 37);
  assert.equal(result.metLastWeek.length + result.week.length, 80);
  assert.ok(result.metLastWeek.every(record => !ids(result.week).includes(record.leadId)));
  assert.equal(result.all.length, 80); assert.equal(result.week.length, 43); assert.equal(new Set(ids(result.week)).size, 43);
});
