const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { getClientMeetingStatus } = require('./clientMeetingStatus.ts');
test('November launch data populates December status with every assigned client counted once', () => {
  const clients = ['A', 'B', 'C', 'D'].map(clientCode => ({ clientCode }));
  const meeting = (clientCode, meetingCode, meetingDate, extra = {}) => ({ clientCode, meetingCode, meetingDate, meetingConducted: 'CONDUCTED', assignedEmployeeCode: 'RM1', ...extra });
  const records = [
    meeting('A', 'A1', '2026-11-01'), meeting('A', 'A2', '2026-12-02'),
    meeting('A', 'A1', '2026-11-01'), meeting('B', 'B1', '2026-10-31'),
    meeting('C', 'C1', '2026-11-10', { meetingConducted: 'NOT_CONDUCTED' }),
    meeting('D', 'D1', '2026-12-03'), meeting('B', 'B2', '2026-11-10', { assignedEmployeeCode: 'RM2' }),
  ];
  assert.deepEqual(getClientMeetingStatus([...clients, clients[0]], records, 'RM1', new Date(2026, 11, 2)), { total: 4, twice: null, once: 1, notMet: 3 });
});
test('empty histories count assigned clients as Not Met', () => {
  assert.equal(getClientMeetingStatus([{ clientCode: 'A' }], [], 'SC1').notMet, 1);
});
