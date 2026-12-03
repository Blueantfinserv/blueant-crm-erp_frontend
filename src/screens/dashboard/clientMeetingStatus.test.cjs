const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { getClientMeetingStatus, getClientMeetingStatusGroups } = require('./clientMeetingStatus.ts');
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

test('status lists partition the directory and match badge counts for both roles', () => {
 for (const employeeCode of ['RM1', 'SC1']) {
  const clients = ['A','B','C'].map(clientCode => ({clientCode}));
  const records = [
   {clientCode:'A',meetingCode:'1',meetingDate:'2026-11-01',meetingConducted:'CONDUCTED',employeeCode},
   {clientCode:'A',meetingCode:'2',meetingDate:'2026-12-03',meetingConducted:'CONDUCTED',employeeCode},
   {clientCode:'B',meetingCode:'3',meetingDate:'2026-11-01',meetingConducted:'CONDUCTED',employeeCode:'OTHER'},
  ];
  const now = new Date(2026,11,3);
  const groups = getClientMeetingStatusGroups([...clients,clients[0]],records,employeeCode,now);
  const counts = getClientMeetingStatus(clients,records,employeeCode,now);
  assert.deepEqual(groups.once.map(client=>client.clientCode),['A']);
  assert.deepEqual(groups.notMet.map(client=>client.clientCode),['B','C']);
  assert.equal(groups.once.length,counts.once);assert.equal(groups.notMet.length,counts.notMet);
 }
});
const { businessTargets, meetingTargets } = require('./dashboardTargets.ts');
test('business and meeting targets use the requested role and period amounts', () => {
 assert.deepEqual(['Today','This Week','This Month'].map(period=>businessTargets('RELATIONSHIP_MANAGER',period)),[
  {sip:10000,lumpsum:200000},{sip:50000,lumpsum:1000000},{sip:200000,lumpsum:4000000},
 ]);
 assert.deepEqual(['Today','This Week','This Month'].map(period=>businessTargets('SALES_COORDINATOR',period)),[
  {sip:5000,lumpsum:40000},{sip:25000,lumpsum:200000},{sip:100000,lumpsum:800000},
 ]);
 assert.deepEqual(meetingTargets('RELATIONSHIP_MANAGER'),[5,25,100]);
 assert.deepEqual(meetingTargets('SALES_COORDINATOR'),[25,125,500]);
});
