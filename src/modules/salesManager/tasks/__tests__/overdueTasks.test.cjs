const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { isOverdueTaskDate, previousVerifiedMeetingDate, taskLastUpdatedDate } = require('../overdueTasks.ts');
const { mapLeadToSalesTask, mapMeetingToSalesTask } = require('../taskMappers.ts');
const { filterSalesTasks } = require('../taskFilters.ts');
const { calendarDateOffset } = require('../taskDateUtils.ts');
const { getActionableTaskMeetings } = require('../taskMeetingSelectors.ts');

test('30 November includes 14 November and earlier, but excludes 15 November and newer', () => {
  const now = new Date(2026, 10, 30, 23, 59);
  for (const date of ['2026-11-14', '2026-11-01', '2026-10-31']) assert.equal(isOverdueTaskDate(date, now), true);
  for (const date of ['2026-11-15', '2026-11-16', '2026-11-30', '2026-12-01', undefined]) assert.equal(isOverdueTaskDate(date, now), false);
  assert.equal(isOverdueTaskDate('2026-11-14T23:59:59', now), true);
  assert.equal(isOverdueTaskDate('2026-12-15', new Date(2027, 0, 1)), true);
  assert.equal(isOverdueTaskDate('2026-12-17', new Date(2027, 0, 1)), false);
});

test('Overdue list uses the same age predicate while ordinary Pending retains recent pending tasks', () => {
  const tasks = [16, 15, 1].map(days => ({
    id: String(days), taskKind: 'LEAD', name: 'Client ' + days, phone: '',
    assignedAt: calendarDateOffset(-days), nextPlanDate: calendarDateOffset(-days),
    lastUpdatedAt: calendarDateOffset(-days), lastUpdated: calendarDateOffset(-days), schedule: 'Pending',
  }));
  const base = { tasks, allLeadTasks: [], pendingTaskMode: true, search: '', taskType: 'All Tasks', taskStage: 'Leads', leadFilter: 'All Prospects', meetingFilter: 'All Meetings', allTaskFilter: 'All Task', futureDayFilter: 'Tomorrow' };
  assert.deepEqual(filterSalesTasks({ ...base, overdueTaskMode: true }).map(task => task.id), ['16']);
  assert.deepEqual(filterSalesTasks(base).map(task => task.id), ['15', '1']);
  assert.deepEqual(filterSalesTasks({ ...base, pendingTaskMode: false, taskType: 'Pending' }).map(task => task.id), ['15', '1']);
  assert.equal(tasks.filter(task => isOverdueTaskDate(task.lastUpdatedAt)).length, filterSalesTasks({ ...base, overdueTaskMode: true }).length);
});

test('overdue follows Last Updated even when follow-up is recent or not scheduled', () => {
  const tasks = [
    { id: 'old-update', taskKind: 'MEETING', scheduledAt: calendarDateOffset(-1), lastUpdatedAt: calendarDateOffset(-16) },
    { id: 'recent-update', taskKind: 'LEAD', assignedAt: calendarDateOffset(-90), nextPlanDate: calendarDateOffset(-30), lastUpdatedAt: calendarDateOffset(-1) },
    { id: 'unscheduled', taskKind: 'LEAD', lastUpdatedAt: calendarDateOffset(-90) },
  ].map(task => ({ name: task.id, phone: '', ...task }));
  const selected = filterSalesTasks({ tasks, allLeadTasks: [], pendingTaskMode: true, overdueTaskMode: true, search: '', taskType: 'All Tasks', taskStage: 'Meetings', leadFilter: 'All Prospects', meetingFilter: 'All Meetings', allTaskFilter: 'All Task', futureDayFilter: 'Tomorrow' });
  assert.deepEqual(selected.map(task => task.id), ['old-update', 'unscheduled']);
});

test('screenshot dates produce six overdue tasks from the same raw dates displayed on cards', () => {
  const now = new Date(2026, 10, 30);
  const fixtures = [
    ['Muneesh', '2026-10-26', undefined], ['Ketan', '2026-11-14', '2026-11-25'],
    ['Prakhar', '2026-10-29', '2026-11-12'], ['Js', '2026-10-29', '2026-11-12'],
    ['Sunita', '2026-11-03', '2026-11-17'], ['Pankaj', '2026-11-04', '2026-11-18'],
    ['Pankaj Aggarwal', '2026-11-24', '2026-11-25'], ['Hardik', '2026-11-20', '2026-11-25'],
  ];
  const tasks = fixtures.map(([name, updated, next], index) => {
    const lead = { leadId: index + 1, assignmentDate: updated, clientName: name };
    if (index < 2) return mapLeadToSalesTask({ ...lead, nextPlanDate: next }, index);
    const current = { meetingCode: 'M' + index, clientName: name, leadId: index + 1, meetingNumber: 2, meetingDate: next };
    const history = [{ meetingCode: 'H' + index, leadId: index + 1, meetingNumber: 1, meetingDate: updated, verificationStatus: 'VERIFIED' }];
    return mapMeetingToSalesTask(current, index, lead, undefined, previousVerifiedMeetingDate(current, history, now));
  });
  assert.deepEqual(tasks.filter(task => isOverdueTaskDate(task.lastUpdatedAt, now)).map(task => task.name), ['Muneesh', 'Ketan', 'Prakhar', 'Js', 'Sunita', 'Pankaj']);
  assert.equal(isOverdueTaskDate(taskLastUpdatedDate({ assignmentDate: '2026-11-24' }, '2026-11-14'), now), true);
});

test('completed and converted work remains excluded from the existing actionable source', () => {
  const rows = [
    { meetingCode: 'OPEN', meetingType: 'FOLLOW_UP', meetingStatus: 'SCHEDULED', leadStatus: 'WORK_IN_PROGRESS' },
    { meetingCode: 'DONE', meetingType: 'FOLLOW_UP', meetingStatus: 'COMPLETED' },
    { meetingCode: 'CONVERTED', meetingType: 'FOLLOW_UP', meetingStatus: 'SCHEDULED', leadStatus: 'CONVERTED_CLIENT' },
  ];
  assert.deepEqual(getActionableTaskMeetings(rows, []).map(meeting => meeting.meetingCode), ['OPEN']);
});
