const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { buildTeamTaskMemberCounts } = loadTs('src/screens/salesTeam/teamTaskMemberCounts.ts');
const { teamTaskBuckets } = loadTs('src/screens/salesTeam/taskSelectors.ts');

test('SM breakdown preserves task rules, zero counts, duplicate handling and today/overdue overlap', () => {
  const members = [
    { employeeId: 10, employeeCode: 'SM-A', employeeName: 'SM A', roleCode: 'SALES_MANAGER' },
    { employeeId: 20, employeeCode: 'SM-B', employeeName: 'SM B', roleCode: 'SM' },
    { employeeId: 30, employeeName: 'SM C', roleCode: 'SALES_MANAGER' },
    { employeeId: 40, employeeName: 'Other role', roleCode: 'RELATIONSHIP_MANAGER' },
  ];
  const today = { leadId: 1, assignedSalesPersonId: 10, assignmentDate: '2026-12-15', nextFollowupDate: '2026-12-16' };
  const buckets = teamTaskBuckets([
    today, today,
    { leadId: 2, assignedEmployeeCode: ' SM-B ', assignmentDate: '2026-12-10', nextFollowupDate: '2026-12-15' },
    { leadId: 3, assignedSalesPersonId: 20, assignmentDate: '2026-10-01', nextFollowupDate: '2026-12-16' },
    { leadId: 4, assignedSalesPersonId: 999, assignmentDate: '2026-12-15', nextFollowupDate: '2026-12-16' },
    { leadId: 5, assignedSalesPersonId: 10, leadStatus: 'CONVERTED', assignmentDate: '2026-10-01' },
  ], new Date('2026-12-16T10:00:00+05:30'));
  assert.deepEqual(buildTeamTaskMemberCounts(members, buckets), [
    { employeeId: 10, employeeName: 'SM A', today: 1, pending: 0, overdue: 0 },
    { employeeId: 20, employeeName: 'SM B', today: 1, pending: 1, overdue: 1 },
    { employeeId: 30, employeeName: 'SM C', today: 0, pending: 0, overdue: 0 },
  ]);
});

test('empty hierarchy never fabricates members from task assignments', () => {
  assert.deepEqual(buildTeamTaskMemberCounts([], { today: [{ assignedSalesPersonId: 10, assignedEmployeeName: 'Unknown' }], pending: [], overdue: [] }), []);
});
