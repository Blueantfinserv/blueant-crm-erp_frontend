const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '../../../../..');
const local = createRequire(path.join(root, 'src/modules/salesManager/tasks/clientTaskData.ts'));
const flush = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);

function historyStore(fetchHistory, options = {}) {
  const filename = path.join(root, 'src/services/ClientHistoryService.ts');
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(name => name.endsWith('/clientMeetingChanges') ? { subscribeClientMeetingChanges: () => () => {} } : name.endsWith('/AuthService')
    ? { authService: { subscribe: () => undefined } }
    : { clientMeetingApi: { getByClientCode: fetchHistory } }, exports);
  const store = new exports.ClientHistoryService(fetchHistory, options);
  store.setAccount('RM:1:AP2605');
  return store;
}

function taskLoader(queueApi, store) {
  const filename = path.join(root, 'src/modules/salesManager/tasks/clientTaskData.ts');
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(name => {
    if (name.endsWith('/clientWorkFollow')) return { clientWorkFollowApi: { getQueue: queueApi } };
    if (name.endsWith('/ClientHistoryService')) return { clientHistoryService: store };
    return local(name);
  }, exports);
  const loader = exports.loadClientTaskQueue;
  loader.getCachedClients = exports.getCachedClientTaskClients;
  return loader;
}

test('dashboard directory reads never request per-client histories, including unknown summaries', async () => {
  let historyReads = 0;
  const store = historyStore(async () => { historyReads++; return []; });
  const clients = Array.from({ length: 100 }, (_, index) => ({ clientCode: `C${index}` }));
  const load = taskLoader(async () => ({ content: clients, totalPages: 1, totalElements: 100 }), store);
  let directory = [], lastProgress;
  await load({ directoryOnly: true, onClients: page => { directory.push(...page); }, onProgress: progress => { lastProgress = progress; } });
  await flush();
  assert.equal(directory.length, 100);
  assert.equal(historyReads, 0);
  assert.equal(lastProgress.historyPending, 0);
  assert.equal(lastProgress.queueComplete, true);
});

test('history-only dashboard reads publish ready pages without waiting for a slow earlier page', async () => {
  const slowPage = deferred();
  const store = historyStore(async code => [{ meetingCode: code + '-meeting' }]);
  const histories = [], pages = [];
  const load = taskLoader(async ({ page }) => page === 0
    ? { content: [], totalPages: 3 }
    : page === 1 ? slowPage.promise : { content: [client('FAST', 2)] }, store);
  const loading = load({ historyOnly: true, onClients: rows => pages.push(...rows), onHistory: row => histories.push(row.clientCode) });
  await flush(); await flush();
  assert.deepEqual(histories, ['FAST']);
  slowPage.resolve({ content: [client('SLOW', 1)] });
  assert.deepEqual(await loading, [], 'the dashboard does not build unused task cards');
  await flush();
  assert.deepEqual(pages.map(row => row.clientCode), ['FAST', 'SLOW']);
  assert.deepEqual(histories, ['FAST', 'SLOW']);
});

test('dashboard publishes cached histories immediately even when all history workers are busy', async () => {
  const slow = deferred();
  const store = historyStore(code => code === 'CACHED' ? Promise.resolve([{ meetingCode: 'saved' }]) : slow.promise);
  await store.refresh('CACHED');
  const received = [];
  const load = taskLoader(async () => ({ content: [...Array.from({ length: 6 }, (_, index) => client('SLOW' + index, index)), client('CACHED', 7)], totalPages: 1 }), store);
  await load({ historyOnly: true, onHistory: row => received.push(row.clientCode) });
  assert.deepEqual(received, ['CACHED']);
  slow.resolve([]); await flush();
  assert.equal(received.length, 7);
});

test('dashboard prioritizes clients with known meetings without excluding clients with missing metadata', async () => {
  const slow = deferred(), started = [];
  const store = historyStore(code => { started.push(code); return slow.promise; }, { concurrency: 50 });
  const clients = Array.from({ length: 14 }, (_, index) => ({ ...client('C' + index, index), totalMeetings: undefined }));
  clients[13].totalMeetings = 1;
  const load = taskLoader(async () => ({ content: clients, totalPages: 1 }), store);
  await load({ historyOnly: true }); await flush();
  assert.equal(started[0], 'C13');
  assert.equal(started.length, 12);
  slow.resolve([]); await flush(); await flush();
  assert.equal(started.length, 14);
});

test('dashboard avoids empty-history requests: 150 clients with three meetings need three reads instead of 150', async () => {
  const rows = Array.from({ length: 150 }, (_, index) => ({ clientCode: 'C' + index, clientId: index, totalMeetings: index < 3 ? 1 : 0 }));
  async function measure(historyOnly) {
    let reads = 0;
    const complete = deferred();
    const store = historyStore(async () => { reads++; return []; });
    const load = taskLoader(async ({ page }) => ({ content: rows.slice(page * 100, (page + 1) * 100), totalPages: 2 }), store);
    await load({ historyOnly, onProgress: progress => { if (progress.queueComplete && progress.historyPending === 0) complete.resolve(); } });
    await complete.promise;
    return reads;
  }
  assert.equal(await measure(false), 150);
  assert.equal(await measure(true), 3);
});

test('zero-count optimization never hides unknown, active, stale cached or explicitly refreshed histories', async () => {
  const requested = [];
  const store = historyStore(async code => { requested.push(code); return [{ meetingCode: code }]; });
  await store.refresh('CACHED');
  store.invalidateAndRefresh('CACHED');
  await flush(); requested.length = 0;
  const rows = [{ clientCode: 'UNKNOWN' }, { clientCode: 'ACTIVE', totalMeetings: 0, activeMeetingCode: 'M1' }, { clientCode: 'DATED', totalMeetings: 0, activeMeetingDate: '2026-11-17' }, { clientCode: 'CACHED', totalMeetings: 0 }, { clientCode: 'EMPTY', totalMeetings: 0 }];
  const received = new Map();
  const load = taskLoader(async () => ({ content: rows, totalPages: 1 }), store);
  await load({ historyOnly: true, onHistory: (row, index, history) => received.set(row.clientCode, history) });
  await flush(); await flush();
  assert.ok(requested.includes('UNKNOWN') && requested.includes('ACTIVE') && requested.includes('DATED'));
  assert.equal(requested.includes('EMPTY'), false);
  assert.equal(received.get('CACHED')[0].meetingCode, 'CACHED');
  await load({ historyOnly: true, forceRefresh: true }); await flush(); await flush();
  assert.ok(requested.includes('EMPTY'), 'explicit refresh bypasses zero-count optimization');
});

test('warm dashboard can read cached client directory synchronously and account changes clear it', async () => {
  const store = historyStore(async () => []);
  const load = taskLoader(async () => ({ content: [client('CACHED', 1)], totalPages: 1 }), store);
  await load({ historyOnly: true });
  assert.deepEqual(load.getCachedClients().map(row => row.clientCode), ['CACHED']);
  store.setAccount('SC:2:DV0101');
  assert.deepEqual(load.getCachedClients(), []);
});

const client = (clientCode, clientId) => ({
  clientCode, clientId, clientName: `Client ${clientCode}`, assignmentDate: '2026-11-01',
  activeMeetingDate: '2026-11-05', totalMeetings: 1,
});

test('basic client pages publish before histories and each history is deduplicated and bounded', async () => {
  const historyRequests = [];
  let active = 0, peak = 0;
  const store = historyStore(code => {
    const request = deferred();
    active += 1;
    peak = Math.max(peak, active);
    historyRequests.push({ code, request, finish: () => { active -= 1; } });
    return request.promise;
  }, { concurrency: 50, retries: 0 });
  const pages = [];
  const queueRequests = [];
  const queueApi = async ({ page, size }) => {
    queueRequests.push({ page, size });
    if (page === 0) return { content: Array.from({ length: 100 }, (_, index) => client(`C${index}`, index)), totalPages: 2, totalElements: 120 };
    return { content: [client('C0', 0), ...Array.from({ length: 19 }, (_, index) => client(`C${100 + index}`, 100 + index))], totalPages: 2, totalElements: 120 };
  };
  const updates = [];
  const progress = [];
  const load = taskLoader(queueApi, store);
  const started = Date.now();
  await load({
    onPage: (tasks, state) => pages.push({ count: tasks.length, visibleAt: Date.now() - started, progress: state }),
    onTaskUpdate: task => updates.push(task),
    onProgress: state => progress.push(state),
  });

  assert.deepEqual(queueRequests, [{ page: 0, size: 100 }, { page: 1, size: 100 }]);
  assert.equal(pages[0].count, 100);
  assert.equal(pages[0].progress.loadedClients, 100);
  assert.equal(pages[1].count, 19, 'duplicate clientCode on the second page is discarded');
  assert.equal(progress.at(-1).queueComplete, true);
  assert.equal(historyRequests.length, 6, 'history workers start immediately but stay capped');
  assert.equal(peak, 6);

  while (updates.length < 119) {
    await flush();
    historyRequests.splice(0).forEach(({ request, finish }) => { finish(); request.resolve([]); });
    await flush();
    if (!historyRequests.length && updates.length < 119) await flush();
  }
  assert.equal(updates.length, 119);
  assert.equal(new Set(updates.map(task => task.clientCode)).size, 119);
  assert.equal(peak, 6);
  assert.equal(progress.at(-1).historyCompleted, 119);
  assert.equal(progress.at(-1).historyPending, 0);
});

test('history failure is isolated; basic card and other client histories still complete', async () => {
  let failedCodes = [];
  const store = historyStore(async code => {
    if (code === 'C1') throw Object.assign(new Error('rate limited'), { status: 429 });
    return [];
  }, { concurrency: 2, retries: 0 });
  const updates = [];
  const errors = [];
  const progress = [];
  const load = taskLoader(async () => ({ content: [client('C1', 1), client('C2', 2)], totalPages: 1, totalElements: 2 }), store);
  const basic = [];
  await load({
    onPage: tasks => basic.push(...tasks),
    onTaskUpdate: task => updates.push(task),
    onHistoryError: (code, error) => { failedCodes.push(code); errors.push(error.message); },
    onProgress: state => progress.push(state),
  });
  await flush();
  assert.equal(basic.length, 2);
  assert.deepEqual(failedCodes, ['C1']);
  assert.deepEqual(errors, ['rate limited']);
  assert.deepEqual(updates.map(task => task.clientCode), ['C1', 'C2']);
  assert.equal(updates[0].historyLoadState, 'error');
  assert.equal(updates[0].verificationPending, true);
  assert.equal(progress.at(-1).historyFailed, 1);
  assert.equal(progress.at(-1).historyPending, 0);
});

test('a later queue page failure preserves already published clients', async () => {
  const store = historyStore(async () => []);
  const pages = [];
  const load = taskLoader(async ({ page }) => {
    if (page === 0) return { content: [{ clientName: 'Visible client' }], totalPages: 2, totalElements: 101 };
    throw new Error('page unavailable');
  }, store);
  await assert.rejects(load({ onPage: tasks => pages.push(...tasks) }), /page unavailable/);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].name, 'Visible client');
});

test('completed work-follow pages and client histories are reused until an explicit refresh', async () => {
  let queueRequests = 0, historyRequests = 0;
  const store = historyStore(async () => { historyRequests += 1; return []; });
  const load = taskLoader(async () => {
    queueRequests += 1;
    return { content: [client('C1', 1)], totalPages: 1, totalElements: 1 };
  }, store);

  await load();
  assert.equal(queueRequests, 1);
  assert.equal(historyRequests, 1);

  await load();
  assert.equal(queueRequests, 1, 'normal load reuses the successful queue page');
  assert.equal(historyRequests, 1, 'normal load reuses successful client history');

  await load({ forceRefresh: true });
  assert.equal(queueRequests, 2, 'explicit refresh fetches the latest queue page');
  assert.equal(historyRequests, 2, 'explicit refresh fetches the latest client history');
});

test('concurrent client queue loads share page and history requests', async () => {
  const queueRequest = deferred(), historyRequest = deferred();
  let queueRequests = 0, historyRequests = 0;
  const store = historyStore(() => { historyRequests += 1; return historyRequest.promise; });
  const load = taskLoader(() => { queueRequests += 1; return queueRequest.promise; }, store);
  const first = load();
  const second = load();
  await flush();
  assert.equal(queueRequests, 1);
  queueRequest.resolve({ content: [client('C1', 1)], totalPages: 1, totalElements: 1 });
  await flush();
  assert.equal(historyRequests, 1);
  historyRequest.resolve([]);
  await Promise.all([first, second]);
});

test('account changes clear reusable work-follow data and isolate the next load', async () => {
  let queueRequests = 0, historyRequests = 0;
  const store = historyStore(async () => { historyRequests += 1; return []; });
  const load = taskLoader(async () => {
    queueRequests += 1;
    return { content: [client('C1', 1)], totalPages: 1, totalElements: 1 };
  }, store);
  await load();
  store.setAccount('SC:2:DV0101');
  await load();
  assert.equal(queueRequests, 2);
  assert.equal(historyRequests, 2);
});

test('account changes and navigation cancellation suppress stale history updates', async () => {
  const history = deferred();
  const store = historyStore(() => history.promise);
  const updates = [];
  const load = taskLoader(async () => ({ content: [client('OLD', 1)], totalPages: 1 }), store);
  await load({ onTaskUpdate: task => updates.push(task) });
  store.setAccount('SC:2:DV0101');
  history.resolve([]);
  await flush();
  assert.deepEqual(updates, []);

  let active = true;
  const nextStore = historyStore(async () => []);
  const nextLoad = taskLoader(async () => ({ content: [client('CANCELLED', 2)], totalPages: 1 }), nextStore);
  const pages = [];
  await nextLoad({ valid: () => active, onPage: tasks => pages.push(...tasks) });
  active = false;
  await flush();
  assert.equal(pages.length, 1, 'data received before navigation may be rendered');
});
