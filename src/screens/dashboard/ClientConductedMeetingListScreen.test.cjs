const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const selectors = {};
new Function('require', 'exports', compile(path.join(__dirname, '../../modules/salesManager/dashboard/components/conductedMeetingList.ts')))(
  () => ({ meetingTitleOrder: () => 1 }), selectors,
);
let snapshot;
const meetingTime = {};
new Function('require', 'exports', compile(path.join(__dirname, 'conductedMeetingTime.ts')))(() => ({}), meetingTime);
const dependencies = {
  './conductedMeetingTime': meetingTime,
  react: { useMemo: read => read() },
  '../../modules/salesManager/tasks/taskMappers': { mapClientBaseToSalesTask: client => ({ taskKind: 'CLIENT', clientCode: client.clientCode, name: client.clientName }), mapLeadToSalesTask: lead => ({ taskKind: 'LEAD', leadId: lead.leadId, name: lead.clientName }) },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
  '../../modules/salesManager/dashboard/components/DashboardListScreen': { DashboardListScreen: 'List' },
  '../../modules/salesManager/dashboard/components/conductedMeetingList': selectors,
  './useClientDashboardData': { useClientDashboardData: (enabled, employeeCode) => {
    assert.equal(enabled, true);
    assert.equal(employeeCode, 'RM1');
    return { clients: [], ...snapshot };
  } },
};
const screen = {};
new Function('require', 'exports', compile(path.join(__dirname, 'ClientConductedMeetingListScreen.tsx')))(name => {
  assert.ok(name in dependencies, `Unexpected read dependency: ${name}`);
  return dependencies[name];
}, screen);
const meeting = (code, client, extra = {}) => ({ meetingCode: code, clientCode: client, clientName: client,
  assignedEmployeeCode: 'RM1', meetingConducted: 'CONDUCTED', meetingDate: '2026-12-03', ...extra });
const render = (id, extra = {}) => screen.ClientConductedMeetingListScreen({
  list: { id, title: 'Meetings', items: [] }, employeeCode: 'RM1', onBack() {}, ...extra,
}).props;

test('conducted rows show PC time for verified meetings and submission time for pending ones', () => {
  snapshot = { meetingsReady: true, meetingError: null, meetings: [
    meeting('V1', 'A', { verificationStatus: 'VERIFIED', verifiedAt: '2026-12-03T09:12:56Z', updatedAt: '2026-12-03T08:00:00Z' }),
    meeting('P1', 'B', { verificationStatus: 'PENDING', createdAt: '2026-12-03T10:25:33', meetingTime: '08:00:00' }),
  ] };
  const items = render('meeting-done-list').list.items;
  assert.match(items[0].dateLabel, /03 Dec 2026 · 14:42$/);
  assert.match(items[1].dateLabel, /03 Dec 2026 · 10:25$/);
  assert.equal(items[0].dateValue, '2026-12-03');
});

test('lead meetings open lead details instead of treating synthetic identities as client codes', () => {
  snapshot = { meetingsReady: true, meetingError: null, meetings: [meeting('LM1', 'lead:42', { leadId: 42, clientName: 'Lead prospect', meetingDate: '2026-12-18' })] };
  const props = render('meeting-done-list');
  assert.equal(props.list.items.length, 1);
  assert.equal(props.list.items[0].dateValue, '2026-12-18');
  assert.deepEqual(props.list.items[0].detailsTask, { taskKind: 'LEAD', leadId: 42, name: 'Lead prospect' });
});

test('conducted list uses ready bulk data immediately without waiting for directory/history or prospect loads', () => {
  snapshot = { meetingsReady: true, clientsReady: false, loading: true, clientError: 'Directory unavailable', meetingError: null,
    meetings: [meeting('M1', 'A', { remarks: 'Discussed SIP', mobileNumber: '123' }), meeting('M1', 'A'),
      meeting('M2', 'B', { meetingConducted: 'NOT_CONDUCTED' }), meeting('M3', 'C', { assignedEmployeeCode: 'SC2' })] };
  const props = render('meeting-done-list', { initialPeriod: 'thisMonth' });
  assert.deepEqual(props.externalState, { loading: false, error: null });
  assert.equal(props.initialPeriod, 'thisMonth');
  assert.equal(props.includeClientMeetings, true);
  assert.equal(props.list.items.length, 1);
  assert.equal(props.list.items[0].primaryText, 'A');
  assert.equal(props.list.items[0].dateValue, '2026-12-03');
  assert.equal(props.list.items[0].remarks, 'Discussed SIP');
  assert.equal(props.list.items[0].mobileNumber, '123');
});

test('frequency buckets use all bulk pages and show one client at its latest conducted date', () => {
  snapshot = { meetingsReady: true, meetingError: null, meetings: [meeting('M1', 'A'), meeting('M1', 'A'),
    meeting('M2', 'A', { meetingDate: '2026-12-04' }), meeting('M3', 'B')] };
  let opened;
  const props = render('meeting-number-list', { meetingNumber: 2, onOpenDetails: task => { opened = task; } });
  props.onOpenDetails(props.list.items[0].detailsTask);
  assert.equal(opened.taskKind, 'CLIENT');
  assert.equal(opened.clientCode, 'A');
  assert.equal(props.list.items.length, 1);
  assert.equal(props.list.items[0].id, 'A');
  assert.equal(props.list.items[0].dateValue, '2026-12-04');
  assert.equal(props.list.items[0].secondaryText, 'At least 2 meetings conducted');
});

test('unavailable list data displays loading or an error rather than a successful empty list', () => {
  snapshot = { meetingsReady: false, meetingError: null, meetings: [] };
  assert.deepEqual(render('meeting-done-list').externalState, { loading: true, error: null });
  snapshot.meetingError = 'List API unavailable';
  assert.deepEqual(render('meeting-done-list').externalState, { loading: false, error: 'List API unavailable' });
});
