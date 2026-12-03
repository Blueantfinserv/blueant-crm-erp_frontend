const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const exportsObject = {};
new Function('exports', ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, 'clientDashboardStore.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exportsObject);
const { ClientDashboardStore } = exportsObject;
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const tick = () => new Promise(resolve => setImmediate(resolve));

test('multiple dashboard widgets share one directory read and one bulk meeting read for 500 clients', async () => {
  let directories = 0, meetings = 0;
  const slow = deferred();
  const store = new ClientDashboardStore({ scope: () => 1,
    directory: async (_valid, publish) => { directories++; publish(Array.from({ length: 500 }, (_, index) => ({ clientCode: `C${index}` }))); },
    meetings: async () => { meetings++; return slow.promise; },
  });
  const first = store.ensure('RM1');
  const second = store.ensure('RM1');
  await tick();
  assert.equal(first, second);
  assert.equal(directories, 1); assert.equal(meetings, 1);
  assert.equal(store.getSnapshot('RM1').clientsReady, true);
  assert.equal(store.getSnapshot('RM1').meetingsReady, false);
  slow.resolve([{ meetingCode: 'M1' }]); await first;
  assert.equal(store.getSnapshot('RM1').meetingsReady, true);
  await store.ensure('RM1');
  assert.equal(directories, 1); assert.equal(meetings, 1);
});
test('meeting analytics can display without waiting for a slower directory request', async () => {
  const slow = deferred();
  const store = new ClientDashboardStore({ scope: () => 1,
    directory: async (_valid, publish) => { await slow.promise; publish([{ clientCode: 'C1' }]); },
    meetings: async () => [{ meetingCode: 'M1' }],
  });
  const loading = store.ensure('RM1'); await tick();
  assert.equal(store.getSnapshot('RM1').meetingsReady, true);
  assert.equal(store.getSnapshot('RM1').clientsReady, false);
  slow.resolve(); await loading;
});
test('warm refresh preserves complete counts rather than publishing half a directory', async () => {
  let reads = 0;
  const slow = deferred();
  const store = new ClientDashboardStore({ scope: () => 1,
    directory: async (_valid, publish) => { if (++reads === 1) publish([{ clientCode: 'C1' }, { clientCode: 'C2' }]); else { publish([{ clientCode: 'C1' }]); await slow.promise; publish([{ clientCode: 'C1' }, { clientCode: 'C2' }, { clientCode: 'C3' }]); } },
    meetings: async () => [],
  });
  await store.ensure('RM1');
  const refreshing = store.ensure('RM1', true); await tick();
  assert.equal(store.getSnapshot('RM1').clients.length, 2);
  assert.equal(store.getSnapshot('RM1').clientsReady, true);
  slow.resolve(); await refreshing;
  assert.equal(store.getSnapshot('RM1').clients.length, 3);
});
test('account changes discard in-flight results and never share another employee snapshot', async () => {
  let scope = 1;
  const slow = deferred();
  const store = new ClientDashboardStore({ scope: () => scope,
    directory: async (_valid, publish) => { await slow.promise; publish([{ clientCode: 'PRIVATE' }]); },
    meetings: async () => { await slow.promise; return [{ meetingCode: 'PRIVATE' }]; },
  });
  const loading = store.ensure('RM1');
  scope = 2; store.clear(); slow.resolve(); await loading;
  assert.equal(store.getSnapshot('RM1').clients.length, 0);
  assert.equal(store.getSnapshot('SC1').meetings.length, 0);
});
test('bulk read failure does not convert missing data into a successful zero count', async () => {
  const store = new ClientDashboardStore({ scope: () => 1, directory: async (_valid, publish) => publish([]), meetings: async () => { throw Error('HTTP 403'); } });
  await store.ensure('RM1');
  assert.equal(store.getSnapshot('RM1').clientsReady, true);
  assert.equal(store.getSnapshot('RM1').meetingsReady, false);
  assert.equal(store.getSnapshot('RM1').meetingError, 'HTTP 403');
});

test('a meeting update during an active load schedules one fresh read after that load', async () => {
  let reads = 0;
  const slow = deferred();
  const store = new ClientDashboardStore({ scope: () => 1, directory: async (_valid, publish) => publish([]),
    meetings: async () => { const read = ++reads; if (read === 1) await slow.promise; return [{ meetingCode: `M${read}` }]; },
  });
  const unsubscribe = store.subscribe(() => {});
  const loading = store.ensure('RM1');
  store.refreshActive(); store.refreshActive();
  slow.resolve(); await loading; await tick();
  assert.equal(reads, 2);
  assert.equal(store.getSnapshot('RM1').meetings[0].meetingCode, 'M2');
  unsubscribe();
});

test('SM and unavailable account scopes do not start RM/SC dashboard reads', async () => {
  const store = new ClientDashboardStore({ scope: () => -1,
    directory: async () => assert.fail('No client account'), meetings: async () => assert.fail('No client account') });
  assert.equal(store.getSnapshot('SM1').clientsReady, false);
  await store.ensure('SM1');
  assert.equal(store.getSnapshot('SM1').loading, false);
});

test('returning to dashboard after more than two minutes does not refetch a loaded session snapshot', async () => {
  let reads = 0, now = 1;
  const store = new ClientDashboardStore({ scope: () => 1, now: () => now,
    directory: async (_valid, publish) => publish([{ clientCode: 'C1' }]),
    meetings: async () => { reads++; return [{ meetingCode: 'M1' }]; } });
  await store.ensure('RM1');
  const snapshot = store.getSnapshot('RM1');
  now += 30 * 60_000;
  await store.ensure('RM1');
  assert.equal(reads, 1); assert.strictEqual(store.getSnapshot('RM1'), snapshot);
  await store.ensure('RM1', true);
  assert.equal(reads, 2);
});
