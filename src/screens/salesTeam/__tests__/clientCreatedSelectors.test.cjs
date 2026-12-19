const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { buildTeamCreatedClients, filterTeamCreatedClients } = loadTs('src/screens/salesTeam/clientCreatedSelectors.ts');
const meeting = (leadId, meetingDate, extra = {}) => ({ leadId, meetingDate, meetingStatus: 'COMPLETED', meetingConducted: 'CONDUCTED', ...extra });
test('Current client statuses use latest conducted meeting date once per stable lead identity', () => {
  const leads = [
    { leadId: 1, clientName: 'New client', leadStatus: 'CONVERTED', assignedUserId: 10 },
    { leadId: 1, leadStatus: 'CONVERTED' },
    { leadId: 2, leadStatus: 'ALREADY_CLIENT', assignedUserId: 20 },
    { leadId: 3, leadStatus: 'WORK_IN_PROGRESS' },
    { leadId: 4, leadStatus: 'CONVERTED', assignmentDate: '2026-12-16' },
  ];
  const rows = buildTeamCreatedClients(leads, [meeting(1, '2026-12-10'), meeting(1, '2026-12-16'), meeting(1, '2026-12-17', { meetingStatus: 'SCHEDULED' }), meeting(2, '2026-12-12'), meeting(3, '2026-12-16'), meeting(4, '2026-12-16', { meetingConducted: 'NOT_CONDUCTED' })]);
  assert.equal(rows.length, 2); assert.equal(rows[0].clientCreatedDate, '2026-12-16'); assert.equal(rows[0].convertedAt, undefined); assert.equal(rows[0].clientCreatedDateSource, 'LATEST_CONDUCTED_MEETING');
  assert.equal(filterTeamCreatedClients(rows, 'today', '2026-12-16').length, 1);
  assert.equal(filterTeamCreatedClients(rows, 'thisWeek', '2026-12-16').length, 1);
  assert.equal(filterTeamCreatedClients(rows, 'last4Weeks', '2026-12-16').length, 2);
  assert.equal(filterTeamCreatedClients(rows, 'last4Weeks', '2026-12-16', '20').length, 1);
});
test('Lead IDs take precedence over names/codes and assignment dates never become creation dates', () => {
  const rows = buildTeamCreatedClients([
    { leadId: 1, leadCode: 'A', leadStatus: 'CONVERTED' },
    { leadCode: 'B', leadStatus: 'CONVERTED', clientName: 'Client B', assignedUserId: 20 },
    { leadId: 3, leadStatus: 'CONVERTED', assignmentDate: '2026-12-16' },
  ], [meeting(999, '2026-12-16', { leadCode: 'A' }), meeting(undefined, '2026-12-15', { leadCode: 'B' })]);
  assert.equal(rows.length, 1); assert.equal(rows[0].leadCode, 'B'); assert.equal(filterTeamCreatedClients(rows, 'thisWeek', '2026-12-16', '20', 'client b').length, 1);
});
test('Indexed latest meetings preserve ID precedence and code fallback when either ID is missing', () => {
  const rows = buildTeamCreatedClients([
    { leadId: 1, leadCode: 'A', leadStatus: 'CONVERTED' },
    { leadCode: 'B', leadStatus: 'ALREADY_CLIENT' },
  ], [
    meeting(999, '2026-12-17', { leadCode: 'A' }),
    meeting(undefined, '2026-12-11', { leadCode: 'A' }),
    meeting(2, '2026-12-12', { leadCode: 'B' }),
  ]);
  assert.deepEqual(rows.map(row => row.clientCreatedDate), ['2026-12-11', '2026-12-12']);
});


test('custom conversion bounds override today, remain inclusive and retain manager/search constraints',()=>{
 const rows=[{clientName:'Client A',clientCreatedDate:'2026-11-01',assignedSalesPersonId:10},{clientName:'Client B',clientCreatedDate:'2026-11-30',assignedSalesPersonId:10},{clientName:'Client C',clientCreatedDate:'2026-12-01',assignedSalesPersonId:10}];
 const range={fromDate:'2026-11-01',toDate:'2026-11-30'};
 assert.equal(filterTeamCreatedClients(rows,'today','2026-12-16','10','Client',range).length,2);
 assert.equal(filterTeamCreatedClients(rows,'today','2026-12-16','20','',range).length,0);
 assert.deepEqual(filterTeamCreatedClients(rows,'today','2026-12-16','10','Client B',range).map(row=>row.clientName),['Client B']);
});
