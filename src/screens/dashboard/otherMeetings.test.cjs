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
  meetingDate: '2026-11-20', meetingConducted: 'CONDUCTED', aloneWith: 'SOMEONE', personName: 'Avesh Kumar', ...extra });
test('Other includes another RM/SC meeting naming the logged-in person, once per meeting', () => {
  const records = [meeting('M1'), meeting('M1'), meeting('M2', { employeeRole: 'SALES_COORDINATOR' }),
    meeting('OWN', { assignedEmployeeCode: 'AV1' }), meeting('ALONE', { aloneWith: 'SELF' }),
    meeting('WRONG', { personName: 'Avesh Sharma' }), meeting('NOT', { meetingConducted: 'NOT_CONDUCTED' }),
    meeting('SM', { employeeRole: 'SALES_MANAGER' }), meeting('REJECTED', { verificationStatus: 'REJECTED' })];
  assert.deepEqual(getOtherMeetings(records, 'AV1', 'Avesh Kumar', new Date(2026, 11, 3)).map(record => record.meetingCode), ['M1', 'M2']);
});
test('legacy name matching ignores case, punctuation, titles and whitespace, but never broad substrings', () => {
  assert.equal(joinedPersonMatches(' Mr. AVESH   KUMAR ', 'Avesh Kumar'), true);
  assert.equal(joinedPersonMatches('Rohit Singh / Avesh Kumar (RM)', 'Avesh Kumar'), true);
  assert.equal(joinedPersonMatches('Avesh Kumar Sharma', 'Avesh Kumar'), false);
  assert.equal(joinedPersonMatches('Avesh', 'Avesh Kumar'), false);
  assert.equal(joinedPersonMatches('', ''), false);
});
test('a corrected latest verification replaces an earlier participant name', () => {
  const records = [meeting('M1', { verifiedAt: '2026-12-01T10:00:00' }),
    meeting('M1', { personName: 'Rohit Singh', verifiedAt: '2026-12-02T10:00:00' }),
    meeting('M2', { isCurrent: false })];
  assert.deepEqual(getOtherMeetings(records, 'AV1', 'Avesh Kumar', new Date(2026, 11, 3)), []);
});
