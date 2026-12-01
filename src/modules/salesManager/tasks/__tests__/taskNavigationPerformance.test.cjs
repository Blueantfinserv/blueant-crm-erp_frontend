const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../../../..');
const filename = path.join(root, 'src/modules/salesManager/tasks/hooks/useSalesManagerTasks.ts');
const local = createRequire(filename);
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, file);
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const flush = () => new Promise(resolve => setImmediate(resolve));
function runner() {
  const slots = [], effects = []; let cursor = 0;
  const react = {
    useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef: initial => { const i = cursor++; return slots[i] ??= { current: initial }; },
    useMemo: callback => { cursor++; return callback(); },
    useEffect: (callback, deps) => { const i = cursor++, previous = slots[i];
      if (!previous || deps.some((value, j) => !Object.is(value, previous.deps[j]))) {
        effects.push(() => { previous?.cleanup?.(); slots[i] = { deps, cleanup: callback() }; });
      }
    },
  };
  const service = key => {
    let state = { [key]: [], isLoading: false, error: null }; const listeners = new Set(); const requests = [];
    const set = patch => { state = { ...state, ...patch }; listeners.forEach(listener => listener(state)); };
    const load = () => { const request = deferred(); requests.push(request); set({ isLoading: true, error: null }); return request.promise; };
    return { requests, getState: () => state, set, subscribe: listener => { listeners.add(listener); listener(state); return () => listeners.delete(listener); }, loadLeads: load, loadMeetings: load,
      getPendingVerificationMeetings: () => [], getVerifiedMeetings: () => [] };
  };
  const leads = service('leads'), meetings = service('meetings'), clients = [];
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(name => {
    if (name === 'react') return react;
    if (name.endsWith('/LeadSearchService')) return { leadSearchService: leads };
    if (name.endsWith('/MeetingService')) return { meetingService: meetings };
    if (name.endsWith('/LeadService')) return { leadService: { getState: () => ({}), subscribe: () => () => {} } };
    if (name.endsWith('/ClientHistoryService')) return { clientHistoryService: {subscribeInvalidatedHistory:()=>()=>{},subscribeClientChange:()=>()=>{}} };
    if (name === '../clientTaskData') return { loadClientTaskQueue: options => { const request = deferred(); clients.push({ request, options }); return request.promise; } };
    return local(name);
  }, exports);
  return { leads, meetings, clients,
    render: (active, historyCycle) => { cursor = 0; const result = exports.useSalesManagerTasks({ includeClientTasks: true, allTaskMode: true, active, historyCycle }); effects.splice(0).forEach(effect => effect()); return result; },
    async finish(index, tasks) {
      const progress = { loadedClients: tasks.length, totalClients: tasks.length, loadedPages: 1, totalPages: 1, queueComplete: true, historyPending: 0, historyCompleted: 0, historyFailed: 0 };
      clients[index].options.onPage(tasks, progress);
      clients[index].options.onProgress(progress);
      leads.set({ leads: [], isLoading: false }); meetings.set({ meetings: [], isLoading: false });
      leads.requests[index].resolve(); meetings.requests[index].resolve(); clients[index].request.resolve(tasks);
      await flush();
    },
  };
}
const task = id => ({ id, taskKind: 'CLIENT', name: `Client ${id}`, phone: '9876543210', schedule: 'Today', scheduledAt: '2026-11-04', nextPlanDate: '2026-11-04' });

test('client task loading restarts after history-cycle cancellation and stale completion cannot block a newer cycle', async () => {
  const r = runner();
  r.render(true, 'cycle-1');
  await flush();
  assert.equal(r.clients.length, 1);

  r.render(true, 'cycle-2');
  await flush();
  assert.equal(r.clients.length, 2, 'changed cycle starts a replacement load');

  r.clients[0].request.resolve([]);
  await flush();
  r.render(true, 'cycle-3');
  await flush();
  assert.equal(r.clients.length, 3, 'stale load completion does not interfere with the next cycle');
});

test('RM/SC Details-to-Back keeps loaded results without refreshing; manual refresh remains progressive', async () => {
  const r = runner(); assert.equal(r.render(true).hasCompleteData, false); await flush();
  const old = [task('1'), task('2')]; await r.finish(0, old);
  const ready = r.render(true); assert.equal(ready.hasCompleteData, true); assert.deepEqual(ready.filteredTasks, old);
  r.render(false); assert.equal(r.leads.requests.length, 1); assert.equal(r.meetings.requests.length, 1);
  r.render(true); await flush(); assert.equal(r.leads.requests.length, 1); assert.equal(r.clients.length, 1);
  const manualRefresh = r.render(true).refreshTasks(); await flush();
  assert.equal(r.leads.requests.length, 2); assert.equal(r.clients.length, 2);
  assert.equal(r.clients[1].options.forceRefresh, true, 'manual refresh bypasses the shared queue/history cache');
  const waiting = r.render(true); assert.equal(waiting.hasCompleteData, true); assert.deepEqual(waiting.filteredTasks, old);
  r.leads.set({ leads: [{ leadId: 3, leadCode: 'L3', clientName: 'new assignment' }], isLoading: false });
  const progressive = r.render(true).filteredTasks;
  assert.ok(progressive.some(task => task.id === 'L3'), 'ready lead is published without waiting for client histories');
  assert.deepEqual(progressive.filter(task => task.taskKind === 'CLIENT'), old, 'previously loaded client tasks remain visible');
  await r.finish(1, [task('3')]); await manualRefresh; assert.deepEqual(r.render(true).filteredTasks, [task('3')]);
});

test('failed background refresh retains complete results; manual retry still performs fresh reads', async () => {
  const r = runner(); r.render(true); await flush(); const old = [task('1')]; await r.finish(0, old); r.render(true);
  const backgroundRefresh = r.render(true).refreshTasks(); await flush();
  r.leads.set({ leads: [], isLoading: false, error: 'server failed' }); r.meetings.set({ meetings: [], isLoading: false });
  r.leads.requests[1].resolve(); r.meetings.requests[1].resolve(); r.clients[1].request.reject(new Error('queue failed')); await flush();
  await backgroundRefresh;
  const failed = r.render(true); assert.equal(failed.hasCompleteData, true); assert.deepEqual(failed.filteredTasks, old); assert.equal(failed.clientError, 'queue failed');
  const retry = failed.refreshTasks(); await flush(); assert.equal(r.clients.length, 3); await r.finish(2, [task('2')]); await retry;
  assert.deepEqual(r.render(true).filteredTasks, [task('2')]);
});

test('ordinary RM/SC task-view selections retain the list key while All Leads keeps its reset', () => {
  const source = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
  const start = source.indexOf('    const onSalesPersonMenuSelect = (key: string) => {');
  const end = source.indexOf('    const currentDate', start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const code = ts.transpileModule(`export function select(key) {
    let screenKey = 0, view = 'task-to-do', filter = 'Today', activeTab = 'dashboard', route = '';
    const setSalesTaskScreenKey = update => { screenKey = typeof update === 'function' ? update(screenKey) : update; };
    const setSalesTaskFilter = value => { filter = value; };
    const setSalesTaskView = value => { view = value; };
    const setActiveTab = value => { activeTab = value; };
    const navigate = value => { route = value; };
    ${handler}
    onSalesPersonMenuSelect(key);
    return { screenKey, view, filter, activeTab, route };
  }`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  new Function('exports', code)(exports);
  const expectedViews = {
    'task-to-do': ['task-to-do', 'Today'],
    'all-task': ['all-task', 'Today'],
    'today-task': ['today-task', 'Today'],
    'pending-task': ['pending-task', 'Pending'],
    'future-3-days': ['future-3-days', 'Future 3 Days'],
  };
  for (const [key, [view, filter]] of Object.entries(expectedViews)) {
    assert.deepEqual(exports.select(key), { screenKey: 0, view, filter, activeTab: 'all-tasks', route: 'leads' });
  }
  assert.equal(exports.select('all-leads').screenKey, 1);
});

test('virtualized rows preserve all records, duplicate identities, complete search and exact ordering', () => {
  const file = path.join(root, 'src/modules/salesManager/tasks/components/VirtualizedTaskList.tsx');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(() => ({}), exports);
  const records = Object.freeze(Array.from({ length: 795 }, (_, index) => task(String(index % 794))));
  for (const columns of [1, 2, 3]) {
    const rows = exports.buildTaskRows(records, columns); const combined = rows.flatMap(row => row.tasks ?? []);
    assert.deepEqual(combined, records); combined.forEach((record, index) => assert.strictEqual(record, records[index]));
    assert.equal(combined.length, 795);
  }
  const { filterSalesTasks } = local('../taskFilters');
  const filtered = filterSalesTasks({ tasks: records, allLeadTasks: [], allTaskMode: true, allTaskFilter: 'All Task', search: 'Client 750' });
  assert.deepEqual(exports.buildTaskRows(filtered, 3).flatMap(row => row.tasks ?? []), [records[750]]);
});

test('opening a large task list uses per-client meeting indexes and preserves prior meeting details', () => {
  const r = runner();
  const count = 500;
  const leads = Array.from({ length: count }, (_, index) => ({
    leadId: index + 1,
    leadCode: `L${index + 1}`,
    clientName: `Client ${index + 1}`,
  }));
  const meetings = leads.flatMap((lead, index) => [
    {
      id: index * 2 + 1,
      meetingCode: `M${index + 1}-1`,
      leadId: lead.leadId,
      leadCode: lead.leadCode,
      meetingNumber: 1,
      meetingDate: '2026-11-10',
      meetingStatus: 'COMPLETED',
      verificationStatus: 'VERIFIED',
      address: `Prior location ${index + 1}`,
      latitude: 12,
      longitude: 77,
    },
    {
      id: index * 2 + 2,
      meetingCode: `M${index + 1}-2`,
      leadId: lead.leadId,
      leadCode: lead.leadCode,
      meetingNumber: 2,
      meetingDate: '2026-12-02',
      meetingStatus: 'SCHEDULED',
      meetingType: 'FOLLOW_UP',
    },
  ]);
  r.leads.set({ leads, isLoading: false, error: null });
  r.meetings.set({ meetings, isLoading: false, error: null });

  const started = performance.now();
  const result = r.render(true);
  const elapsed = performance.now() - started;
  const taskList = result.filteredTasks;

  assert.equal(taskList.length, count);
  assert.ok(elapsed < 600, `task-list derivation took ${elapsed.toFixed(1)} ms`);
  assert.equal(taskList[0].lastUpdatedAt, '2026-11-10');
  assert.equal(taskList[0].locationText, 'Prior location 1');
});

test('App keeps the same keyed RM/SC list during Details and leaves SM on its existing route', () => {
  const source = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
  const branch = source.slice(source.indexOf('    const clientRole ='), source.indexOf('    switch (screen) {'));
  const code = ts.transpileModule(`export function render(backendRole, screen, history, account) {
    const clientHistoryReloadCycle={current:undefined};
    const screenHistory={current:history}, authenticatedUserKey=account, salesTaskScreenKey=0, salesTaskFilter='Today', salesTaskView='task-to-do';
    const selectedSalesTask={taskKind:'CLIENT',clientCode:'C1'}; const renderShell=value=>value; const goBack=()=>{};
    const View='View', SalesManagerTasksScreen='Tasks', ClientWorkFollowScreen='Clients', SalesManagerLeadDetailScreen='Details';
    ${branch} return null;
  }`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React }, fileName: 'test.tsx' }).outputText;
  const exports = {}, React = { createElement: (type, props, ...children) => ({ type, key: props?.key, props: { ...props, children } }) };
  new Function('exports', 'React', code)(exports, React);
  for (const role of ['RELATIONSHIP_MANAGER', 'SALES_COORDINATOR']) {
    for (const origin of ['leads', 'client-work-follow']) {
      const before = exports.render(role, origin, [], 'user1');
      const details = exports.render(role, 'sales-task-details', [origin], 'user1');
      const after = exports.render(role, origin, [], 'user1');
      const list = tree => tree.props.children[0].props.children[0];
      assert.equal(list(before).type, list(details).type); assert.equal(list(before).key, list(details).key); assert.equal(list(after).key, list(before).key);
      assert.equal(details.props.children[0].props.style.display, 'none'); assert.equal(after.props.children[0].props.style.display, 'flex');
      assert.notEqual(list(exports.render(role, origin, [], 'user2')).key, list(before).key);
    }
  }
  assert.equal(exports.render('SALES_MANAGER', 'leads', [], 'sm'), null);
});


test('All Clients screen uses progressive cards and retains them when later loading fails', () => {
  const source = fs.readFileSync(path.join(root, 'src/screens/ClientWorkFollowScreen.tsx'), 'utf8');
  assert.ok(source.includes('loadClientTaskQueue({'));
  assert.ok(source.includes('forceRefresh: refresh || Boolean(cycle)'));
  assert.ok(source.includes('onClients:'));
  assert.ok(source.includes('setClients(previous =>'));
  assert.ok(source.includes('error && !clients.length'));
  assert.equal(source.includes('active && !wasActive.current'), false, 'returning from Details does not force a full queue refresh');
  assert.ok(source.includes('loadId.current += 1'));
});


test('previous visible task data cannot open a client update before fresh verification succeeds', async () => {
  const app = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
  const start = app.indexOf("    if (task.taskKind === 'CLIENT') {");
  const end = app.indexOf('    if (task.verificationPending)', start + 1);
  const branch = ts.transpileModule(`export async function guard(task,clientHistoryService,hasPendingClientVerification,setMessage,setClientMeetingTask){${app.slice(start,end)}}`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports={}; new Function('exports',branch)(exports);
  for (const outcome of ['pending','verified','failed','account-changed']) {
    const request=deferred();let opened=null,message=null,current=true,calls=0;
    const service={captureScope:()=>1,isCurrentScope:()=>current,refresh:()=>{calls++;return request.promise;}};
    const pending=exports.guard({taskKind:'CLIENT',clientCode:'C1',verificationPending:false},service,rows=>rows.some(row=>row.verificationStatus==='PENDING'||row.verifiedByPc===false),value=>{message=value;},value=>{opened=value;});
    assert.equal(calls,1);assert.equal(opened,null);
    if(outcome==='failed') request.reject(new Error('network unavailable'));
    else {if(outcome==='account-changed')current=false;request.resolve([{verificationStatus:outcome==='pending'?'PENDING':'VERIFIED',verifiedByPc:outcome!=='pending'}]);}
    await pending;
    assert.equal(opened!==null,outcome==='verified');
    if(outcome==='failed')assert.equal(message,'network unavailable');
  }
});


test('All Clients screen keeps history failure feedback without progress narration', () => {
  const source=fs.readFileSync(path.join(root,'src/screens/ClientWorkFollowScreen.tsx'),'utf8');
  assert.ok(source.includes('progress.historyFailed > 0'));
  assert.ok(source.includes('error && !clients.length'));
  assert.equal(source.includes('Loading clients:'),false);
  assert.equal(source.includes('Updating meeting history for'),false);
  assert.equal(source.includes('All ${progress.loadedClients} clients'),false);
});


test('partial history enrichment cannot replace complete global task inputs during refresh',async()=>{
 const r=runner();r.render(true);await flush();const old=[task('1'),task('2')];await r.finish(0,old);r.render(true);
 const refresh=r.render(true).refreshTasks();await flush();
 const progress={loadedClients:1,totalClients:2,loadedPages:1,totalPages:1,queueComplete:true,historyPending:1,historyCompleted:0,historyFailed:0};
 r.clients[1].options.onPage([{...task('3'),historyLoadState:'loading',verificationPending:true}],progress);r.clients[1].options.onProgress(progress);
 const partial=r.render(true);assert.deepEqual(partial.filteredTasks,old);assert.equal(partial.taskDataComplete,false);
 await r.finish(1,[task('3')]);await refresh;assert.deepEqual(r.render(true).filteredTasks,[task('3')]);
});
