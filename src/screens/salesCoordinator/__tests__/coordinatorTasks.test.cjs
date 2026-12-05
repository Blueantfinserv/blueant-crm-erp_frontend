const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const compile = source => ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;
const constants = {};
new Function('exports', compile(fs.readFileSync(path.join(__dirname, '../coordinatorConstants.ts'), 'utf8')))(constants);
const exported = {};
new Function('require', 'exports', compile(fs.readFileSync(path.join(__dirname, '../coordinatorTasks.ts'), 'utf8')))(
  () => constants, exported);
const build = exported.buildCoordinatorTasks;
const lead = (id, extra = {}) => ({ leadId: id, leadCode: `L${id}`, clientName: `Client ${id}`,
  assignedEmployeeName: 'RM', assignedEmployeeCode: 'RM1', assignedAt: '2026-12-01', ...extra });

test('task rows retain order, suppress duplicate lead cards and exclude closed leads', () => {
  const active = { leadId: 1, meetingCode: 'M1', meetingStatus: 'SCHEDULED', meetingDate: '2026-12-04' };
  const rows = build([lead(1), lead(2), lead(3, { leadStatus: 'CONVERTED_CLIENT' })], [active,
    { leadId: 3, meetingCode: 'CLOSED', meetingStatus: 'SCHEDULED' }], [], []);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].leadId, 2);
  assert.equal(rows[0].meetingTitle, 'Lead');
  assert.equal(rows[0].meetingDate, '2026-12-01');
  assert.equal(rows[1], active);
});

test('latest next plan retains ID, code and phone matching and stable source-order ties', () => {
  const rows = build([lead(1, { mobileNumber: '+91 123' }), lead(2)], [
    { leadId: 1, meetingStatus: 'COMPLETED', nextMeetingDate: '2026-12-05', updatedAt: '2026-12-02' },
  ], [{ mobileNumber: '91123', nextMeetingDate: '2026-12-06', updatedAt: '2026-12-03' }], [
    { leadCode: 'L1', nextMeetingDate: '2026-12-07', updatedAt: '2026-12-03' },
    { leadCode: 'L2', nextMeetingDate: '2026-12-08', workflowUpdatedAt: '2026-12-04' },
  ]);
  assert.deepEqual(rows.map(row => row.meetingDate), ['2026-12-06', '2026-12-08']);
});

test('conflicting ID/code matches retain the first assigned lead status', () => {
  const rows = build([lead(1, { leadStatus: 'CONVERTED_CLIENT' }), lead(2)], [
    { leadId: 1, leadCode: 'L2', meetingCode: 'M1', meetingStatus: 'SCHEDULED' },
  ], [], []);
  assert.deepEqual(rows.map(row => row.leadId), [2]);
});

test('1,000 leads and 500 historical meetings require one plan-index pass, not 500,000 scans', () => {
  let planReads = 0;
  const meetings = Array.from({ length: 500 }, (_, id) => ({
    leadId: id, meetingStatus: 'COMPLETED', updatedAt: '2026-12-02',
    get nextMeetingDate() { planReads++; return '2026-12-05'; },
  }));
  const rows = build(Array.from({ length: 1000 }, (_, id) => lead(id)), meetings, [], []);
  assert.equal(rows.length, 1000);
  assert.equal(rows[0].meetingDate, '2026-12-05');
  assert.equal(rows[999].meetingDate, '2026-12-01');
  assert.ok(planReads <= 1000, `Only index reads and selected dates are needed, received ${planReads}`);
});

test('ready Tasks render while Today is still loading or has failed; own task errors remain visible', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../SalesCoordinatorScreen.tsx'), 'utf8');
  const start = source.indexOf("{tab === 'tasks' ? <ScrollView");
  const fragment = source.slice(start + "{tab === 'tasks' ? ".length, source.indexOf(' : <ScrollView', start));
  const compiled = compile(`export const render = () => (${fragment});`);
  const element = (type, props) => ({ type, props });
  const ctx = { ScrollView: 'ScrollView', View: 'View', Text: 'Text', MeetingTableHeader: 'Header', State: 'State', Cards: 'Cards', Pagination: 'Pagination',
    styles: {}, compact: false, loading: true, error: 'Today unavailable', tabLoading: {}, tabLoadingError: {}, permissions: [],
    tabLoadingProgress: {}, tab: 'tasks', taskRecords: [], taskColumnFilters: {}, pagedTasks: [], filteredTasks: [], taskPage: 0,
    setTaskColumnFilters() {}, setTaskPage() {} };
  const out = {};
  new Function('ctx', 'require', 'exports', `with(ctx) { ${compiled} }`)(ctx,
    () => ({ jsx: element, jsxs: element, Fragment: 'Fragment' }), out);
  const flatten = node => !node || typeof node !== 'object' ? [] : Array.isArray(node)
    ? node.flatMap(flatten) : [node, ...flatten(node.props?.children)];
  assert.ok(flatten(out.render()).some(node => node.type === 'Cards'));
  ctx.tabLoadingError.tasks = 'Tasks unavailable';
  const failed = flatten(out.render());
  assert.ok(!failed.some(node => node.type === 'Cards'));
  assert.ok(failed.some(node => node.type === 'State' && node.props.message === 'Tasks unavailable'));
});
