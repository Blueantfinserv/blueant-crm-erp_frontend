const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { getOtherMeetings, joinedPersonMatches } = require('./otherMeetings.ts');
const meeting = (code, extra = {}) => ({ meetingCode: code, assignedEmployeeCode: 'RM2', employeeRole: 'RM',
  meetingDate: '2026-12-03', verificationStatus: 'PENDING', aloneWith: 'SOMEONE', personName: 'Mr. Avesh', ...extra });
test('Other includes pending RM/SC meetings from 3 Dec naming the logged-in person, once per meeting', () => {
  const records = [meeting('M1'), meeting('M1'), meeting('M2', { employeeRole: 'SALES_COORDINATOR', newMeetingDate: '2026-12-04' }),
    meeting('OWN', { assignedEmployeeCode: 'AV1' }), meeting('ALONE', { aloneWith: 'SELF' }),
    meeting('WRONG', { personName: 'Mr. Avesh Kumar Sharma' }), meeting('OLD', { meetingDate: '2026-12-02' }),
    meeting('SM', { employeeRole: 'SALES_MANAGER' }), meeting('REJECTED', { verificationStatus: 'REJECTED' })];
  assert.deepEqual(getOtherMeetings(records, 'AV1', 'Avesh Kumar').map(record => record.meetingCode), ['M1', 'M2']);
});
test('legacy name matching ignores case, punctuation, titles and whitespace, but never broad substrings', () => {
  assert.equal(joinedPersonMatches(' Mr. AVESH   KUMAR ', 'Avesh Kumar'), true);
  assert.equal(joinedPersonMatches('Rohit Singh / Avesh Kumar (RM)', 'Avesh Kumar'), true);
  assert.equal(joinedPersonMatches('Mr. Avesh', 'Avesh Kumar'), true);
  assert.equal(joinedPersonMatches('Mr. Rohit Raman', 'Rohit'), true);
  assert.equal(joinedPersonMatches('Avesh Kumar Sharma', 'Avesh Kumar'), false);
  assert.equal(joinedPersonMatches('', ''), false);
  assert.equal(joinedPersonMatches('Mr. Kumar', 'Rajnish Kumar'), false);
  assert.equal(joinedPersonMatches('Mr. Mukesh Rajnish', 'Rajnish'), false);
});
test('all configured RM/SC names match their full or single-name login identity', () => {
  const people = [
    ['Mr. Rohit Raman', 'Rohit Raman'], ['Mr. Sachin Narang', 'Sachin Narang'],
    ['Mr. Rahul', 'Rahul Kumar'], ['Mr. Avesh', 'Avesh Kumar'],
    ['Mr. Rajnish', 'Rajnish Kumar'], ['Mr. Alok', 'Alok Kumar'],
    ['Mr. Harsh Pandey', 'Harsh Pandey'], ['Mr. Mukesh', 'Mukesh Kumar'],
    ['Mr. Sudeep Pandey', 'Sudeep Pandey'], ['Mr. Yogendra', 'Yogendra Kumar'],
    ['Mr. Vikram', 'Vikram Kumar'],
  ];
  for (const [personName, fullName] of people) assert.equal(joinedPersonMatches(personName, fullName), true, personName);
});
test('a corrected latest pending record replaces an earlier participant name', () => {
  const records = [meeting('M1', { createdAt: '2026-12-01T10:00:00', updatedAt: '2026-12-03T10:00:00' }),
    meeting('M1', { personName: 'Mr. Rohit Raman', createdAt: '2026-12-01T10:00:00', updatedAt: '2026-12-04T10:00:00' }),
    meeting('M2', { isCurrent: false })];
  assert.deepEqual(getOtherMeetings(records, 'AV1', 'Avesh Kumar'), []);
});

test('pending meeting fields count without conducted or verified status when joined person matches', () => {
  const pending = meeting('PENDING', {
    meetingDate: undefined, newMeetingDate: '2026-12-04T10:00:00',
    aloneWith: undefined, meetingWith: 'SOMEONE_ELSE',
    verificationStatus: 'PENDING', meetingConducted: undefined,
  });
  assert.deepEqual(getOtherMeetings([pending], 'AV1', 'Avesh Kumar').map(record => record.meetingCode), ['PENDING']);
});

test('a verified 3 Dec meeting assigned to another RM counts for Rajnish', () => {
  const record = meeting('BA-CLM-2026-001296', {
    assignedEmployeeCode: 'MK1908',
    assignedEmployeeName: 'Mukesh Kumar',
    employeeRole: 'RM',
    personName: 'Mr. Rajnish',
    meetingDate: '2026-12-03',
    verificationStatus: 'VERIFIED',
    meetingConducted: 'CONDUCTED',
  });
  assert.deepEqual(getOtherMeetings([record], 'RN0708', 'Rajnish').map(item => item.meetingCode), ['BA-CLM-2026-001296']);
});

test('current PC verification credits Rajnish once despite older attempts and the original meeting date', () => {
  const current = meeting('BA-CLM-2026-001296', {
    assignedEmployeeCode: 'MK1908', personName: 'Mr. Rajnish',
    meetingDate: '2026-12-02', newMeetingDate: '2026-12-03',
    verificationStatus: 'VERIFIED', isCurrent: true,
  });
  const legacy = { ...current, isCurrent: undefined, personName: 'Mr. Alok', verifiedAt: '2026-12-04T10:38:56' };
  for (const records of [[current, legacy], [legacy, current]]) {
    assert.equal(getOtherMeetings(records, 'RN0708', 'Rajnish Kumar').length, 1);
    assert.equal(getOtherMeetings(records, 'MK1908', 'Mukesh Kumar').length, 0);
  }
});
