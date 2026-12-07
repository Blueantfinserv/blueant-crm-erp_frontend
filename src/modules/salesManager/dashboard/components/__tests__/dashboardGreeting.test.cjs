const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../../greeting.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const helper = {};
new Function('exports', code)(helper);

test('local-time greeting switches at every specified boundary', () => {
  for (const [hour, minute, expected] of [
    [0, 0, 'Good Night'], [4, 59, 'Good Night'], [5, 0, 'Good Morning'],
    [11, 59, 'Good Morning'], [12, 0, 'Good Afternoon'],
    [14, 59, 'Good Afternoon'], [15, 0, 'Good Evening'],
    [18, 59, 'Good Evening'], [19, 0, 'Good Night'], [23, 59, 'Good Night'],
  ]) assert.equal(helper.dashboardGreeting(new Date(2026, 10, 30, hour, minute)), expected);
});

test('boundary timer advances to the next local greeting, including the next day', () => {
  for (const [hour, minute] of [[4, 59], [11, 59], [14, 59], [18, 59]]) {
    const now = new Date(2026, 10, 30, hour, minute, 59, 999);
    assert.equal(helper.nextGreetingDelay(now), 1);
    assert.notEqual(helper.dashboardGreeting(now), helper.dashboardGreeting(new Date(now.getTime() + 1)));
  }
  const now = new Date(2026, 10, 30, 23, 59, 59);
  const next = new Date(now.getTime() + helper.nextGreetingDelay(now));
  assert.equal(next.getDate(), 1);
  assert.equal(next.getMonth(), 11);
  assert.equal(next.getHours(), 5);
  assert.equal(helper.dashboardGreeting(next), 'Good Morning');
});

test('SM KPI configuration uses actual task counts and replaces the old score/pending cards', () => {
  const compiled = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../../mock/todayOverviewData.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const data = {};
  new Function('exports', compiled)(data);
  const cards = data.smTaskOverviewCards({ today: 6, overdue: 5, pending: 3, taskToDo: 19, future: 18, allTasks: 8240 });
  const metrics = cards.filter(card => !card.scoreDetails);
  assert.deepEqual(metrics.map(card => card.title), ["Today's Task", 'Overdue Task', 'Pending Task', 'Total Task Due', 'Upcoming Meetings', 'All Task']);
  assert.deepEqual(metrics.map(card => card.value), [6, 5, 3, 19, 18, 8240]);
  assert.equal(cards.find(card => card.scoreDetails).scoreDetails.rank, null);
  const empty = data.smTaskOverviewCards({ today: 0, overdue: 0, pending: 0, taskToDo: 0, future: 0, allTasks: 0 });
  assert.ok(empty.filter(card => !card.scoreDetails).every(card => card.value === 0));
});

test('each dashboard task card opens the corresponding existing task view', () => {
  const app = fs.readFileSync(path.join(__dirname, '../../../../../../App.tsx'), 'utf8');
  const body = app.match(/onOpenTaskFilter=\{\(filter\) => \{([\s\S]*?)\}\}/)?.[1];
  assert.ok(body);
  const open = new Function('filter', 'setSalesTaskView', 'setSalesTaskFilter', 'setSalesTaskScreenKey', 'navigate', body);
  for (const [filter, expected] of [['Today', 'today-task'], ['Pending', 'pending-task'], ['Overdue', 'overdue-task'], ['Task To Do', 'task-to-do'], ['Future 3 Days', 'future-3-days'], ['All Task', 'all-task']]) {
    let view, route, key;
    open(filter, value => { view = value; }, () => {}, update => { key = update(5); }, value => { route = value; });
    assert.equal(view, expected);
    assert.equal(route, 'leads');
    assert.equal(key, 6);
  }
});

test('mobile SM dashboard reduces the header-to-greeting and stacked section spacing', () => {
  const screen = fs.readFileSync(path.join(__dirname, '../../../../../screens/DashboardScreen.tsx'), 'utf8');
  assert.match(screen, /width < 768 && styles\.smTopPhone/);
  assert.match(screen, /smTopPhone:\s*\{\s*marginTop:\s*-12,\s*paddingTop:\s*0,\s*paddingBottom:\s*4,\s*gap:\s*8\s*\}/);
});

test('All Prospects is removed only from the SM menu while All Task remains', () => {
  const app = fs.readFileSync(path.join(__dirname, '../../../../../../App.tsx'), 'utf8');
  const declaration = app.match(/const salesPersonMenu = \[[\s\S]*?\] as const;/)?.[0];
  assert.ok(declaration);
  const code = ts.transpileModule(declaration, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const menuFor = new Function('backendRole', code + '\nreturn salesPersonMenu;');
  assert.ok(!menuFor('SALES_MANAGER').some(item => item.key === 'all-leads'));
  assert.ok(menuFor('SALES_MANAGER').some(item => item.key === 'all-task'));
  for (const role of ['RELATIONSHIP_MANAGER', 'SALES_COORDINATOR']) {
    assert.ok(menuFor(role).some(item => item.key === 'all-leads'));
  }
});

test('dashboard loading survives the parent account-scope reset after child effects mount', async () => {
  const screen = fs.readFileSync(path.join(__dirname, '../../../../../screens/DashboardScreen.tsx'), 'utf8');
  const effect = screen.match(/useEffect\(\(\) => \{\s*if \(!isSalesWorkspace\) return;[\s\S]*?\}, \[[^\]]+\]\);/)?.[0];
  assert.ok(effect);
  const compiled = ts.transpileModule(effect, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const makeService = key => {
    let generation = 0;
    let state = { [key]: [], timestamp: null, isLoading: false, error: null };
    const listeners = new Set();
    const emit = next => { state = { ...state, ...next }; listeners.forEach(listener => listener(state)); };
    const load = async () => {
      const owner = generation;
      emit({ isLoading: true });
      await Promise.resolve();
      if (owner === generation) emit({ [key]: [{ id: 1 }], timestamp: 'loaded', isLoading: false });
    };
    return { getState: () => state, subscribe: listener => { listeners.add(listener); listener(state); return () => listeners.delete(listener); },
      loadLeads: load, loadMeetings: load,
      reset: () => { generation++; emit({ [key]: [], timestamp: null, isLoading: false }); },
    };
  };
  const leads = makeService('leads'), meetings = makeService('meetings');
  let start;
  new Function('useEffect', 'isSalesWorkspace', 'meetingService', 'leadSearchService', 'setMeetingState', 'setLeadState', 'user', 'isLayoutOnlyDashboard', 'refreshCycle', compiled)(
    callback => { start = callback; }, true, meetings, leads, () => {}, () => {}, { id: 1, employeeId: 'SM1' }, false, 0,
  );
  const cleanup = start();
  leads.reset(); meetings.reset();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(leads.getState().leads.length, 1);
  assert.equal(meetings.getState().meetings.length, 1);
  cleanup();
});

test('dashboard task cards populate from actual task selectors and due dates', () => {
  const load = relative => {
    const exports = {};
    const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, relative), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    new Function('exports', js)(exports);
    return exports;
  };
  const selectors = load('../../../tasks/taskMeetingSelectors.ts');
  const dates = load('../../../tasks/taskDateUtils.ts');
  const overdue = load('../../../tasks/overdueTasks.ts');
  const data = load('../../mock/todayOverviewData.ts');
  const leads = [1, 2, 3, 4, 5].map(leadId => ({ leadId, leadCode: 'L' + leadId, leadStatus: 'WORK_IN_PROGRESS', assignmentDate: dates.calendarDateOffset(0) }));
  leads[1].assignmentDate = dates.calendarDateOffset(-16);
  leads.push({ leadId: 6, leadStatus: 'CONVERTED' });
  const meetings = [0, -16, -1, 1].map((offset, index) => ({
    meetingCode: 'M' + index, leadId: index + 1, leadCode: 'L' + (index + 1),
    meetingType: 'FOLLOW_UP', meetingStatus: 'SCHEDULED', meetingDate: dates.calendarDateOffset(offset),
  }));
  meetings.push({ ...meetings[0], meetingCode: 'Mextra', meetingDate: dates.calendarDateOffset(2) });
  const screen = fs.readFileSync(path.join(__dirname, '../../../../../screens/DashboardScreen.tsx'), 'utf8');
  const declaration = screen.match(/const salesOverviewCards = useMemo\(\(\) => \{[\s\S]*?\}, \[leadState.leads[^\]]*\]\);/)?.[0];
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const evaluate = (leadOverrides = {}, meetingOverrides = {}, role = 'SALES_MANAGER') => new Function('useMemo', 'leadState', 'meetingState', 'meetingService', 'getActionableTaskMeetings', 'getTaskSchedule', 'matchesAssignmentTaskFilter', 'isHiddenCompletedLead', 'isRemovedLead', 'isOverdueTaskDate', 'previousVerifiedMeetingDate', 'taskLastUpdatedDate', 'smTaskOverviewCards', 'todayOverviewData', 'role', 'isLayoutOnlyDashboard', compiled + '\nreturn salesOverviewCards;')(
    callback => callback(), { leads, ...leadOverrides }, { meetings, ...meetingOverrides }, { getPendingVerificationMeetings: () => [], getVerifiedMeetings: () => [] },
    selectors.getActionableTaskMeetings, selectors.getTaskSchedule, dates.matchesAssignmentTaskFilter,
    selectors.isHiddenCompletedLead, selectors.isRemovedLead, overdue.isOverdueTaskDate, overdue.previousVerifiedMeetingDate, overdue.taskLastUpdatedDate, data.smTaskOverviewCards, data.todayOverviewData, role,
    role === 'RELATIONSHIP_MANAGER' || role === 'SALES_COORDINATOR',
  );
  const values = cards => cards.filter(card => !card.scoreDetails).map(card => card.value);
  assert.deepEqual(values(evaluate()), [2, 1, 1, 4, 2, 6]);
  assert.deepEqual(values(evaluate({ isLoading: true }, { isLoading: true })), [2, 1, 1, 4, 2, 6], 'background refresh keeps existing numbers');
  assert.deepEqual(values(evaluate({ error: 'Offline' }, { error: 'Offline' })), [2, 1, 1, 4, 2, 6], 'failed refresh keeps existing numbers');
  assert.ok(values(evaluate({ leads: [], isLoading: true }, { meetings: [], isLoading: true })).every(value => value === '—'), 'first load does not claim zero');
  assert.deepEqual(values(evaluate({ leads: [], timestamp: 'loaded', isLoading: true }, { meetings: [], timestamp: 'loaded', isLoading: true })), [0, 0, 0, 0, 0, 0], 'successfully loaded empty accounts retain zero during refresh');
});

test('RM and SC dashboards show only the four requested task counts', () => {
  const load = relative => {
    const exports = {};
    const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, relative), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    new Function('exports', js)(exports);
    return exports;
  };
  const selectors = load('../../../tasks/taskMeetingSelectors.ts');
  const dates = load('../../../tasks/taskDateUtils.ts');
  const overdue = load('../../../tasks/overdueTasks.ts');
  const data = load('../../mock/todayOverviewData.ts');
  const screen = fs.readFileSync(path.join(__dirname, '../../../../../screens/DashboardScreen.tsx'), 'utf8');
  const declaration = screen.match(/const salesOverviewCards = useMemo\(\(\) => \{[\s\S]*?\}, \[leadState.leads[^\]]*\]\);/)?.[0];
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const evaluate = role => new Function('useMemo', 'leadState', 'meetingState', 'meetingService', 'getActionableTaskMeetings', 'getTaskSchedule', 'matchesAssignmentTaskFilter', 'isHiddenCompletedLead', 'isRemovedLead', 'isOverdueTaskDate', 'previousVerifiedMeetingDate', 'taskLastUpdatedDate', 'smTaskOverviewCards', 'todayOverviewData', 'role', 'isLayoutOnlyDashboard', compiled + '\nreturn salesOverviewCards;')(
    callback => callback(),
    { leads: [{ leadId: 1, leadCode: 'L1', leadStatus: 'WORK_IN_PROGRESS', assignmentDate: dates.calendarDateOffset(0) }], timestamp: 'loaded', isLoading: false, error: null },
    { meetings: [], timestamp: 'loaded', isLoading: false, error: null },
    { getPendingVerificationMeetings: () => [], getVerifiedMeetings: () => [] },
    selectors.getActionableTaskMeetings, selectors.getTaskSchedule, dates.matchesAssignmentTaskFilter,
    selectors.isHiddenCompletedLead, selectors.isRemovedLead, overdue.isOverdueTaskDate, overdue.previousVerifiedMeetingDate, overdue.taskLastUpdatedDate,
    data.smTaskOverviewCards, data.todayOverviewData, role, true,
  );
  for (const role of ['RELATIONSHIP_MANAGER', 'SALES_COORDINATOR']) {
    const cards = evaluate(role);
    assert.deepEqual(cards.filter(card => !card.scoreDetails).map(({ id, value }) => [id, value]), [
      ['todays-meetings', 1], ['pending-meetings', '-'], ['normal-pending-tasks', '-'],
      ['task-to-do', 1], ['future-3-days', 0], ['all-task', 1],
    ]);
  }
});

test('hamburger navigation and dismissal run in the same event without deferring the destination', () => {
  const screen = fs.readFileSync(path.join(__dirname, '../../../../../layout/TopNavigation.tsx'), 'utf8');
  const body = screen.match(/disabled=\{disabled\}\s*onPress=\{\(\) => \{([\s\S]*?)\}\}\s*style=\{styles.dropdownItem\}/)?.[1];
  assert.ok(body);
  const press = new Function('closeMenu', 'isSalesPersonMenu', 'key', 'handleProfilePress', 'onSalesPersonMenuSelect', 'onTabPress', 'tab', body);
  for (const salesMenu of [true, false]) {
    const events = [];
    press(() => events.push('closed'), salesMenu, 'all-task', () => events.push('profile'), key => events.push(key), tab => events.push(tab.key), { key: 'reports' });
    assert.deepEqual(events, [salesMenu ? 'all-task' : 'reports', 'closed']);
  }
  const events = [];
  press(() => events.push('closed'), true, 'profile', () => events.push('profile'));
  assert.deepEqual(events, ['profile', 'closed']);
});

test('greeting fits its measured width on web, grows back on resize and cleans up observers', async () => {
  const screen = fs.readFileSync(path.join(__dirname, '../../../../../screens/DashboardScreen.tsx'), 'utf8');
  assert.match(screen, /ref=\{greetingTextRef\}[^>]*numberOfLines=\{width < 768 \? 1 : 2\}[^>]*adjustsFontSizeToFit/);
  const effect = screen.match(/useLayoutEffect\(\(\) => \{[\s\S]*?\}, \[greetingLabel, greetingMaxFontSize, width, hasSalesDashboardLayout\]\);/)?.[0];
  assert.ok(effect);
  const compiled = ts.transpileModule(effect, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const container = { clientWidth: 210 };
  const element = {
    parentElement: container, style: { fontSize: '22px' },
    get clientWidth() { return container.clientWidth; },
    get scrollWidth() { return Math.max(this.clientWidth, parseFloat(this.style.fontSize) * 25); },
  };
  let resize, disconnected = false, start, resolveFonts;
  const ready = new Promise(resolve => { resolveFonts = resolve; });
  new Function('useLayoutEffect', 'Platform', 'hasSalesDashboardLayout', 'greetingTextRef', 'greetingLabel', 'greetingMaxFontSize', 'width', 'ResizeObserver', 'document', compiled)(
    callback => { start = callback; }, { OS: 'web' }, true, { current: element }, 'Good Morning, Abhijeet 👋', 22, 320,
    class { constructor(callback) { resize = callback; } observe() {} disconnect() { disconnected = true; } }, { fonts: { ready } },
  );
  const cleanup = start();
  for (const width of [210, 280, 320, 700]) {
    container.clientWidth = width;
    resize();
    assert.ok(parseFloat(element.style.fontSize) * 25 <= width, 'entire greeting including emoji fits');
  }
  assert.equal(element.style.fontSize, '22px', 'restores preferred font size when space returns');
  cleanup();
  assert.equal(disconnected, true);
  element.style.fontSize = '18px';
  resolveFonts();
  await ready;
  await Promise.resolve();
  assert.equal(element.style.fontSize, '18px', 'font completion after unmount cannot mutate old DOM');
});
