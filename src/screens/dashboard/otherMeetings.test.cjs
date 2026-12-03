const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, 'otherMeetings.ts'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exported = {};
new Function('require', 'exports', output)(name => {
  if (name === '../../modules/salesManager/dashboard/components/conductedMeetingList') {
    return {
      isConductedMeeting: meeting => meeting.meetingConducted === 'CONDUCTED' || meeting.meetingStatus === 'COMPLETED',
      matchesConductedMeetingDateRange: (value, from, to) => {
        const date = value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
        return Boolean(date && date >= from && date <= to);
      },
    };
  }
  throw new Error(`Unexpected dependency: ${name}`);
}, exported);

const meeting = (meetingCode, assignedEmployeeCode, employeeRole, overrides = {}) => ({
  meetingCode,
  assignedEmployeeCode,
  employeeRole,
  aloneWith: 'SOMEONE',
  personName: 'Nitin Kumar',
  meetingConducted: 'CONDUCTED',
  meetingDate: '2026-11-15',
  verificationStatus: 'VERIFIED',
  ...overrides,
});
const asOf = new Date(2026, 11, 1);

test('other RM and SC meetings match the logged-in name but exclude own assignments', () => {
  const rows = [
    meeting('own', 'rm1', 'RM'),
    meeting('other-rm', 'RM2', 'RELATIONSHIP_MANAGER', { personName: 'Mr. Nitin Kumar (RM)' }),
    meeting('other-sc', 'SC2', 'SALES_COORDINATOR', { personName: 'Asha and Nitin Kumar' }),
    meeting('unmatched', 'RM3', 'RM', { personName: 'Another Person' }),
    meeting('sales-manager', 'SM1', 'SALES_MANAGER'),
    meeting('alone', 'RM4', 'RM', { aloneWith: 'SELF' }),
    meeting('not-conducted', 'SC3', 'SC', { meetingConducted: 'NOT_CONDUCTED' }),
    meeting('rejected', 'RM5', 'RM', { verificationStatus: 'REJECTED' }),
  ];

  assert.deepEqual(
    exported.getOtherMeetings(rows, 'RM1', 'Nitin Kumar', asOf).map(row => row.meetingCode),
    ['other-rm', 'other-sc'],
  );
});

test('latest correction is used before deciding if a meeting qualifies', () => {
  const rows = [
    meeting('corrected', 'RM2', 'RM', { verifiedAt: '2026-12-01T10:00:00Z' }),
    meeting('corrected', 'RM2', 'RM', { verifiedAt: '2026-12-02T10:00:00Z', meetingConducted: 'NOT_CONDUCTED' }),
    meeting('current', 'SC2', 'SC', { isCurrent: false }),
  ];

  assert.deepEqual(exported.getOtherMeetings(rows, 'RM1', 'Nitin Kumar', asOf), []);
});

test('name matching tolerates titles, punctuation, and joined-name separators', () => {
  assert.equal(exported.joinedPersonMatches('Dr. Nitin Kumar / Someone Else', 'nitin kumar'), true);
  assert.equal(exported.joinedPersonMatches('Someone Else', 'Nitin Kumar'), false);
  assert.equal(exported.joinedPersonMatches('Nitin Kumar', ' '), false);
});

test('Other includes only last-month meeting dates, using meetingDate before its fallback', () => {
  const rows = [
    meeting('november-start', 'RM2', 'RM', { meetingDate: '2026-11-01' }),
    meeting('november-end', 'SC2', 'SC', { meetingDate: '2026-11-30' }),
    meeting('older', 'RM3', 'RM', { meetingDate: '2026-10-31' }),
    meeting('this-month', 'SC3', 'SC', { meetingDate: '2026-12-01' }),
    meeting('missing-date', 'RM4', 'RM', { meetingDate: undefined }),
    meeting('fallback-in-range', 'RM5', 'RM', { meetingDate: undefined, newMeetingDate: '2026-11-15' }),
    meeting('fallback-shadowed', 'RM6', 'RM', { meetingDate: '2026-10-30', newMeetingDate: '2026-11-15' }),
  ];

  assert.deepEqual(
    exported.getOtherMeetings(rows, 'RM1', 'Nitin Kumar', asOf).map(row => row.meetingCode),
    ['november-start', 'november-end', 'fallback-in-range'],
  );
});
