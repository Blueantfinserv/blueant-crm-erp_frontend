const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { mapTeamProspectToSalesTask } = loadTs('src/screens/salesTeam/taskMapper.ts');
test('Enriched list fields supply the reused SM card without additional data requests', () => {
  const task = mapTeamProspectToSalesTask({ leadId: 12, uniqueLeadId: 'uuid', clientName: 'Test Prospect', mobileNumber: '9876543210', location: 'Ghaziabad', lastRemarks: 'Call after lunch', assignmentDate: '2026-10-24', lastUpdatedDate: '2026-12-12', nextFollowupDate: '2026-12-19' }, 0);
  assert.equal(task.name, 'Test Prospect'); assert.equal(task.phone, '9876543210'); assert.equal(task.locationText, 'Ghaziabad'); assert.equal(task.remarks, 'Call after lunch'); assert.equal(task.lastUpdated, '12 Dec'); assert.equal(task.nextFollowUpDate, '19 Dec'); assert.equal(task.uniqueLeadId, 'uuid');
});
test('Absent follow-up stays not scheduled even if due date falls back to assignment', () => {
  const task = mapTeamProspectToSalesTask({ leadId: 12, assignmentDate: '2026-10-24', dueDate: '2026-10-24', nextFollowupDate: null, lastUpdatedDate: null }, 0);
  assert.equal(task.nextFollowUpDate, 'Not scheduled'); assert.equal(task.lastUpdated, '24 Oct'); assert.equal(task.remarks, 'No remarks available.');
});
test('Active meeting identifiers and title are preserved for the shared Details page', () => {
  const task = mapTeamProspectToSalesTask({ leadId: 12, activeMeetingCode: 'M12', activeMeetingTitle: '3rd Meeting', activeMeetingNumber: 4, activeMeetingStatus: 'SCHEDULED' }, 0);
  assert.equal(task.id, 'M12'); assert.equal(task.taskKind, 'MEETING'); assert.equal(task.meetingCode, 'M12'); assert.equal(task.taskLabel, '3rd Meeting'); assert.equal(task.meetingNumber, 4);
});
