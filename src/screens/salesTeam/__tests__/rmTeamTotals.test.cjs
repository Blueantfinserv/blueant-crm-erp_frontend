const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const members = [
  { employeeId: 1, employeeCode: 'RM1', roleCode: 'RELATIONSHIP_MANAGER' },
  { employeeId: 2, employeeCode: 'SC2', roleCode: 'SALES_COORDINATOR' },
];

test('prospect count uses backend totalElements with a one-record request and the RM/SC filter', async () => {
  const ts = require('typescript');
  const source = require('node:fs').readFileSync('src/api/meeting.ts', 'utf8');
  const output = {};
  new Function('require', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(name => name.includes('SecureStorageService')
    ? { SecureStorageService: { getToken: async () => 'test-session' } }
    : { requestWithSessionRefresh: async (token, send) => send(token) }, output);
  const savedFetch = global.fetch;
  const calls = [];
  let totalElements = 235;
  global.fetch = async (url, init) => {
    calls.push([url, init]);
    return { ok: true, status: 200, json: async () => ({ success: true, data: { content: [{}], totalElements } }) };
  };
  try {
    assert.equal(await output.meetingApi.getRmTeamProspectTotal({ scEmployeeId: 2 }), 235);
    assert.ok(calls[0][0].endsWith('/dashboard/prospects?page=0&size=1'));
    assert.deepEqual(JSON.parse(calls[0][1].body), { bucket: 'ALL', scEmployeeId: 2 });
    assert.equal(calls[0][1].headers.Authorization, 'Bearer test-session');
    totalElements = undefined;
    await assert.rejects(output.meetingApi.getRmTeamProspectTotal({}), /count is unavailable/);
  } finally { global.fetch = savedFetch; }
});

test('prospect filters distinguish RM, SC and the mapped combined team without SM-only or date limits', () => {
  const { rmTeamMemberFilter } = loadTs('src/screens/salesTeam/rmTeamTotals.ts', { 'src/api/crmAssignment.ts': {} });
  assert.deepEqual(rmTeamMemberFilter(members), { rmEmployeeIds: [1], scEmployeeIds: [2] });
  assert.deepEqual(rmTeamMemberFilter(members, 1), { rmEmployeeId: 1 });
  assert.deepEqual(rmTeamMemberFilter(members, 2), { scEmployeeId: 2 });
  assert.throws(() => rmTeamMemberFilter(members, 99), /Selected team member/);
});

test('assigned clients count includes imported records across every page, excludes unrelated owners and deduplicates', async () => {
  const calls = [];
  const pages = [
    [{ id: 10, salesPersonId: 1 }, { id: 11, salesPersonCode: 'SC2' }, { id: 12, salesPersonId: 99, salesPersonCode: 'RM1' }],
    [{ id: 10, salesPersonId: 1 }, { clientCode: 'IMPORTED', assignedSalesPersonCode: 'RM1' }, { id: 13, createdBySalesPersonCode: 'RM1' }],
  ];
  const { loadRmAssignedClientCount } = loadTs('src/screens/salesTeam/rmTeamTotals.ts', {
    'src/api/crmAssignment.ts': { crmAssignmentApi: { getVerifiedSearchClientsPage: async (page, size, signal) => {
      calls.push({ page, size, signal });
      return { content: pages[page], totalPages: 2, totalElements: 6, number: page };
    } } },
  });
  const signal = new AbortController().signal;
  assert.equal(await loadRmAssignedClientCount(members, signal), 3);
  assert.deepEqual(calls.map(call => call.page), [0, 1]);
  assert.ok(calls.every(call => call.size === 100 && call.signal === signal));
  assert.equal(await loadRmAssignedClientCount([members[1]], signal), 1);
  assert.equal(await loadRmAssignedClientCount([], signal), 0);
});

test('assigned clients errors never publish a partial total and cancellation stops further pages', async () => {
  let fail = true;
  const { loadRmAssignedClientCount } = loadTs('src/screens/salesTeam/rmTeamTotals.ts', {
    'src/api/crmAssignment.ts': { crmAssignmentApi: { getVerifiedSearchClientsPage: async page => {
      if (fail && page === 1) throw new Error('Access denied');
      return { content: [{ id: 10, salesPersonId: 1 }], number: page, totalPages: 2, totalElements: 99 };
    } } },
  });
  await assert.rejects(loadRmAssignedClientCount(members, new AbortController().signal), /Access denied/);
  fail = false;
  await assert.rejects(loadRmAssignedClientCount(members, new AbortController().signal), /incomplete/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(loadRmAssignedClientCount(members, controller.signal), /cancelled/);
});

function hookHarness() {
  const states = [], effects = [], requests = [];
  let cursor = 0;
  const { useRmTeamTotals } = loadTs('src/screens/salesTeam/useRmTeamTotals.ts', {
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useEffect: effect => effects.push(effect),
    },
    'src/api/meeting.ts': { meetingApi: { getRmTeamProspectTotal: (filter, signal) => new Promise((resolve, reject) => requests.push({ kind: 'prospects', filter, signal, resolve, reject })) } },
    'src/screens/salesTeam/rmTeamTotals.ts': {
      rmTeamMemberFilter: (rows, id) => id === 2 ? { scEmployeeId: 2 } : { rmEmployeeIds: [1], scEmployeeIds: [2] },
      loadRmAssignedClientCount: (rows, signal) => new Promise((resolve, reject) => requests.push({ kind: 'clients', rows, signal, resolve, reject })),
    },
  });
  return { effects, requests, render: (selected, enabled = true, loading = false) => {
    cursor = 0;
    return useRmTeamTotals(86, members, selected, enabled, loading, null);
  } };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('totals load independently, use selected SC scope and discard previous-selection requests', async () => {
  const h = hookHarness();
  h.render();
  const stop = h.effects[0]();
  h.requests.find(request => request.kind === 'prospects').resolve(200);
  h.requests.find(request => request.kind === 'clients').reject(new Error('Client access denied'));
  await settle();
  const state = h.render();
  assert.equal(state.prospects.value, 200);
  assert.equal(state.clients.error, 'Client access denied');
  assert.equal(h.render(2).prospects.value, undefined);
  stop();
  h.effects.at(-1)();
  const pending = h.requests.slice(2);
  assert.deepEqual(pending.find(request => request.kind === 'clients').rows, [members[1]]);
  assert.deepEqual(pending.find(request => request.kind === 'prospects').filter, { scEmployeeId: 2 });
  pending.forEach(request => request.resolve(4));
  await settle();
  assert.equal(h.render(2).clients.value, 4);
  assert.equal(h.render(2).prospects.value, 4);
});

test('SM-TL and a still-loading roster do not start RM-TL total requests', () => {
  for (const [enabled, loading] of [[false, false], [true, true]]) {
    const h = hookHarness();
    h.render(undefined, enabled, loading);
    h.effects[0]();
    assert.equal(h.requests.length, 0);
  }
});
