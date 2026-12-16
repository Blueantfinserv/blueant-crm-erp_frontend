const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

let clearSessionCache;
const { buildTeamJoinedLeadDetails, buildTeamJoinedLeadMetrics, cacheTeamJoinedLeadMetrics, getCachedTeamJoinedLeadMetrics } = loadTs('src/screens/salesTeam/teamJoinedLeadSelectors.ts', {
  'src/modules/salesManager/tasks/taskMeetingSelectors.ts': {
    isHiddenCompletedLead: status => ['ALREADY_CLIENT', 'CONVERTED', 'CONVERTED_CLIENT'].includes(status),
    isRemovedLead: status => ['REMOVED', 'NOT_INTERESTED', 'CLIENT_REMOVED', 'CLIENT_NOT_INTERESTED'].includes(status),
  },
  'src/modules/salesManager/dashboard/components/conductedMeetingList.ts': {
    isConductedMeeting: meeting => meeting.meetingConducted === 'CONDUCTED' || meeting.meetingStatus === 'COMPLETED',
  },
  '../../services/SecureStorageService': {
    SecureStorageService: { subscribeSessionChanges: listener => { clearSessionCache = listener; return () => {}; } },
  },
});

test('joined-lead metrics are cached by dashboard identity and cleared when the session changes', () => {
  const identity = 'session:team:2026-12-16';
  const metrics = [{ employeeId: 10, employeeName: 'SM A', activeLeadCount: 20, joinedLeadCount: 5 }];
  cacheTeamJoinedLeadMetrics(identity, metrics);
  assert.equal(getCachedTeamJoinedLeadMetrics(identity), metrics);
  assert.equal(getCachedTeamJoinedLeadMetrics('other:team:2026-12-16'), null);
  clearSessionCache();
  assert.equal(getCachedTeamJoinedLeadMetrics(identity), null);
});

test('counts distinct active leads with verified SOMEONE meetings under their assigned SM', () => {
  const metrics = buildTeamJoinedLeadMetrics([
    { employeeId: 10, employeeCode: 'SM10', employeeName: 'SM A', roleCode: 'SALES_MANAGER' },
    { employeeId: 20, employeeCode: 'SM20', employeeName: 'SM B', roleCode: 'SM' },
    { employeeId: 30, employeeCode: 'OTHER', employeeName: 'Other Role', roleCode: 'ADMIN' },
  ], [
    { leadId: 1, leadCode: 'L1', assignedSalesPersonId: 10, leadStatus: 'ASSIGNED' },
    { leadId: 1, leadCode: 'L1', assignedSalesPersonId: 10, leadStatus: 'ASSIGNED' },
    { leadId: 2, assignedSalesPersonId: 10, leadStatus: 'CONVERTED' },
    { leadId: 3, assignedSalesPersonId: 10, leadStatus: 'REMOVED' },
    { leadId: 4, assignedSalesPersonId: 20, leadStatus: 'ASSIGNED' },
  ], [
    { meetingCode: 'M1', leadId: 1, employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
    { meetingCode: 'M2', leadId: 1, employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
    { meetingCode: 'M3', leadId: 1, employeeCode: 'SM10', aloneWith: 'SELF', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
    { meetingCode: 'M4', leadId: 4, employeeCode: 'SM20', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'PENDING' },
    { meetingCode: 'M5', leadId: 4, employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
  ]);

  assert.deepEqual(metrics, [
    { employeeId: 10, employeeName: 'SM A', activeLeadCount: 1, joinedLeadCount: 1 },
    { employeeId: 20, employeeName: 'SM B', activeLeadCount: 1, joinedLeadCount: 0 },
  ]);
});

test('matches meetings by lead code when IDs are absent and keeps members with no active leads', () => {
  const metrics = buildTeamJoinedLeadMetrics([
    { employeeId: 10, employeeCode: 'SM10', employeeName: 'SM A', roleCode: 'SALES_MANAGER' },
    { employeeId: 20, employeeCode: 'SM20', employeeName: 'SM B', roleCode: 'SALES_MANAGER' },
  ], [
    { leadCode: 'L1', assignedEmployeeCode: 'SM10', leadStatus: 'ASSIGNED' },
  ], [
    { leadCode: 'L1', employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingConducted: 'CONDUCTED', verifiedBy: 'reviewer' },
  ]);

  assert.deepEqual(metrics, [
    { employeeId: 10, employeeName: 'SM A', activeLeadCount: 1, joinedLeadCount: 1 },
    { employeeId: 20, employeeName: 'SM B', activeLeadCount: 0, joinedLeadCount: 0 },
  ]);
});

test('deduplicates prospect rows that share lead aliases and counts a joined lead once', () => {
  const metrics = buildTeamJoinedLeadMetrics([
    { employeeId: 10, employeeCode: 'SM10', employeeName: 'SM A', roleCode: 'SALES_MANAGER' },
  ], [
    { leadId: 1, leadCode: 'L1', uniqueLeadId: 'U1', assignedSalesPersonId: 10, leadStatus: 'ASSIGNED' },
    { leadCode: 'L1', uniqueLeadId: 'U1', assignedEmployeeCode: 'SM10', leadStatus: 'ASSIGNED' },
    { uniqueLeadId: 'U2', assignedSalesPersonId: 10, leadStatus: 'ASSIGNED' },
  ], [
    { leadId: 1, leadCode: 'L1', employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
  ]);

  assert.deepEqual(metrics, [
    { employeeId: 10, employeeName: 'SM A', activeLeadCount: 2, joinedLeadCount: 1 },
  ]);
});

test('returns only matching joined prospects for the per-manager drilldown', () => {
  const prospects = [
    { leadId: 1, leadCode: 'L1', clientName: 'Joined Lead', assignedSalesPersonId: 10, leadStatus: 'ASSIGNED' },
    { leadId: 2, leadCode: 'L2', clientName: 'Not Joined', assignedSalesPersonId: 10, leadStatus: 'ASSIGNED' },
  ];
  const details = buildTeamJoinedLeadDetails([
    { employeeId: 10, employeeCode: 'SM10', employeeName: 'SM A', roleCode: 'SALES_MANAGER' },
  ], prospects, [
    { leadId: 1, employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
  ]);

  assert.equal(details[0].joinedLeadCount, 1);
  assert.deepEqual(details[0].joinedLeads, [prospects[0]]);
  assert.deepEqual(buildTeamJoinedLeadMetrics([
    { employeeId: 10, employeeCode: 'SM10', employeeName: 'SM A', roleCode: 'SALES_MANAGER' },
  ], prospects, [
    { leadId: 1, employeeCode: 'SM10', aloneWith: 'SOMEONE', meetingStatus: 'COMPLETED', verificationStatus: 'VERIFIED' },
  ]), [{
    employeeId: 10,
    employeeName: 'SM A',
    activeLeadCount: 2,
    joinedLeadCount: 1,
  }]);
});
