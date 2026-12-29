const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { selectRmScMembers } = loadTs('src/screens/salesTeam/teamMemberSelectors.ts');

test('RM-TL dropdown selects RM and SC by role, excluding self, SM, duplicates and invalid members', () => {
  const members = selectRmScMembers([
    { employeeId: 86, employeeName: 'Own', roleCode: 'RM_TL' },
    { employeeId: 1, employeeName: 'Z RM', roleCode: 'ROLE_RM' },
    { employeeId: 2, employeeName: 'A SC', roleCode: 'SALES_COORDINATOR' },
    { employeeId: 1, employeeName: 'Z RM', roleCode: 'RELATIONSHIP_MANAGER' },
    { employeeId: 3, employeeName: 'SM', roleCode: 'SALES_MANAGER' },
    { employeeId: -1, employeeName: 'Invalid', roleCode: 'RM' },
    { employeeId: 4, employeeName: ' ', roleCode: 'SC' },
  ]);
  assert.deepEqual(members.map(member => [member.employeeId, member.roleCode]), [[2, 'SALES_COORDINATOR'], [1, 'RELATIONSHIP_MANAGER']]);
});

test('member roster uses the existing authenticated dashboard endpoint with no user-search or SM-only filters', async () => {
  const previousFetch = global.fetch;
  const calls = [];
  const ts = require('typescript');
  const source = require('node:fs').readFileSync('src/api/meeting.ts', 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const output = {};
  new Function('require', 'exports', code)(name => name.includes('SecureStorageService')
    ? { SecureStorageService: { getToken: async () => 'test-session' } }
    : { requestWithSessionRefresh: async (token, send) => send(token) }, output);
  const { meetingApi } = output;
  global.fetch = async (url, init) => {
    calls.push([url, init]);
    return { ok: true, status: 200, json: async () => ({ success: true, data: [] }) };
  };
  try {
    const controller = new AbortController();
    await meetingApi.getSalesTeamMembers(controller.signal);
    assert.equal(calls.length, 1);
    assert.ok(calls[0][0].endsWith('/v1/meetings/dashboard/member-performance'));
    assert.equal(calls[0][1].method, 'POST');
    assert.deepEqual(JSON.parse(calls[0][1].body), {});
    assert.equal(calls[0][1].headers.Authorization, 'Bearer test-session');
    assert.ok(calls[0][1].signal instanceof AbortSignal);
  } finally { global.fetch = previousFetch; }
});

function harness() {
  const states = [], effects = [], requests = [];
  let cursor = 0;
  const { useMappedRmTeam } = loadTs('src/screens/salesTeam/useMappedRmTeam.ts', {
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useEffect: effect => effects.push(effect),
    },
    'src/api/meeting.ts': { meetingApi: { getSalesTeamMembers: signal => new Promise((resolve, reject) => requests.push({ signal, resolve, reject })) } },
    'src/services/SecureStorageService.ts': { SecureStorageService: { getSessionScope: () => 'test-session', subscribeSessionChanges: () => () => {} } },
  });
  return {
    effects, requests,
    render: id => { cursor = 0; return useMappedRmTeam(id); },
    remount: () => { states.length = 0; effects.length = 0; },
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('mapped roster loads for current RM-TL and clears old members on account changes', async () => {
  const h = harness();
  assert.equal(h.render(86).loading, true);
  const stop = h.effects[0]();
  h.requests[0].resolve({data:[{ employeeId:86,employeeName:'Own RM-TL',roleCode:'RM_TL' },{ employeeId: 1, employeeName: 'Mapped RM',roleCode:'RELATIONSHIP_MANAGER' },{ employeeId: 2,employeeName:'Mapped SC',roleCode:'SALES_COORDINATOR' }]});
  await settle();
  assert.equal(h.render(86).members[0].employeeName, 'Mapped RM');
  assert.deepEqual(h.render(90).members, []);
  stop();
  assert.equal(h.requests[0].signal.aborted, true);
});

test('cached roster is immediately available and is not fetched again after leaving and returning', async () => {
  const h = harness();
  h.render(86);
  h.effects[0]();
  h.requests[0].resolve({ data: [{ employeeId: 1, employeeName: 'Mapped RM', roleCode: 'RELATIONSHIP_MANAGER' }] });
  await settle();
  h.remount();
  const returned = h.render(86);
  assert.equal(returned.loading, false);
  assert.equal(returned.members[0].employeeName, 'Mapped RM');
  h.effects[0]();
  assert.equal(h.requests.length, 1);
});

test('aborted requests cannot publish names and backend errors remain visible for retry', async () => {
  const h = harness();
  h.render(86);
  const stop = h.effects[0]();
  stop();
  h.requests[0].resolve({data:[{employeeId:1, employeeName: 'Stale',roleCode:'RELATIONSHIP_MANAGER' }]});
  await settle();
  assert.deepEqual(h.render(86).members, []);
  h.effects.at(-1)();
  h.requests.at(-1).reject(new Error('Access denied to mapped team'));
  await settle();
  const state = h.render(86);
  assert.equal(state.loading, false);
  assert.equal(state.error, 'Access denied to mapped team');
  assert.deepEqual(state.members, []);
  await state.reload();
  h.render(86);
  h.effects.at(-1)();
  assert.equal(h.requests.length, 3);
});

test('invalid member response reports an error rather than an empty authorized team', async () => {
  const h = harness();
  h.render(86);
  h.effects[0]();
  h.requests[0].resolve({ data: {} });
  await settle();
  assert.match(h.render(86).error, /incomplete/);
});
