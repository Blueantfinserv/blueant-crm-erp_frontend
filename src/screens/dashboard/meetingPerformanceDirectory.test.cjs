const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file, dependencies = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function('require', 'exports', source)(name => dependencies[name], exports);
  return exports;
}
const { buildMeetingPerformanceDirectory } = load('meetingPerformanceDirectory.ts');
const conducted = load('../../modules/salesManager/dashboard/components/conductedMeetingList.ts', {
  '../../tasks/taskMappers': { meetingTitleOrder: () => 1 },
});
const { getClientMeetingStatus } = load('clientMeetingStatus.ts', {
  '../../modules/salesManager/dashboard/components/conductedMeetingList': conducted,
});

test('RM assigned leads contribute to Once Met and Not Met without requiring client conversion', () => {
  const directory = buildMeetingPerformanceDirectory([], [
    { leadId: 1, clientName: 'Met lead', assignedEmployeeCode: 'RM1' },
    { leadId: 2, clientName: 'Unmet lead', assignedEmployeeCode: 'RM1' },
    { leadId: 3, clientName: 'Other employee', assignedEmployeeCode: 'SC2' },
  ], 'RM1');
  const meetings = [{ meetingCode: 'M1', clientCode: 'lead:1', assignedEmployeeCode: 'RM1', meetingDate: '2026-12-18', meetingConducted: 'CONDUCTED' }];
  assert.equal(directory.length, 2);
  assert.deepEqual(getClientMeetingStatus(directory, meetings, 'RM1', new Date(2026, 11, 21)), {
    total: 2, twice: null, once: 1, notMet: 1,
  });
  assert.equal(conducted.countUniqueConductedClients(meetings, '2026-12-01', '2026-12-21'), 1);
  assert.equal(meetings.filter(row => conducted.matchesConductedMeetingDateRange(row.meetingDate, '2026-12-14', '2026-12-20')).length, 1);
});

test('lead and client IDs do not collide, duplicate leads and unrelated employees are excluded', () => {
  const directory = buildMeetingPerformanceDirectory([
    { clientId: 1, clientCode: 'C1', assignedSalesPersonCode: 'RM1' },
    { clientCode: 'C2', assignedSalesPersonCode: 'SC2' },
  ], [
    { leadId: 1, assignedEmployeeCode: 'RM1' },
    { leadId: 1, assignedEmployeeCode: 'RM1' },
  ], 'RM1');
  assert.deepEqual(directory.map(row => row.clientCode), ['C1', 'lead:1']);
});
