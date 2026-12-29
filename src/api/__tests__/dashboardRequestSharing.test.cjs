const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { getApiErrorMessage } = require('../../screens/salesTeam/__tests__/loadTs.cjs').loadTs('src/api/apiErrorMessage.ts');
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
  const requests = [];
  let clear, token = 'token-A', scope = 'session-A';
  const output = {};
  const code = ts.transpileModule(fs.readFileSync('src/api/meeting.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function('require', 'exports', 'fetch', code)(name => name.includes('SecureStorageService')
    ? { SecureStorageService: { getToken: async () => token, getSessionScope: () => scope, subscribeSessionChanges: callback => { clear = callback; } } }
    : { getApiErrorMessage, requestWithSessionRefresh: async (accessToken, send) => send(accessToken) }, output,
  (url, init) => new Promise((resolve, reject) => {
    requests.push({ url, init, reply: (data = [], status = 200) => resolve({ ok: status === 200, status, json: async () => status === 200 ? { success: true, data } : { success: false, message: 'Backend unavailable' } }) });
    init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Cancelled'), { name: 'AbortError' })), { once: true });
  }));
  return { api: output.meetingApi, requests, switchSession: () => { token = 'token-B'; scope = 'session-B'; clear(); } };
}

test('identical simultaneous dashboard reads share one request, while later reads stay fresh', async () => {
  const h = fixture();
  const first = h.api.getSalesTeamMembers();
  const second = h.api.getSalesTeamMembers();
  await tick();
  assert.equal(h.requests.length, 1);
  const members = [{ employeeId: 1, roleCode: 'SALES_MANAGER' }];
  h.requests[0].reply(members);
  assert.deepEqual((await first).data, members);
  assert.deepEqual((await second).data, members);
  const fresh = h.api.getSalesTeamMembers();
  await tick(); assert.equal(h.requests.length, 2);
  h.requests[1].reply([]); assert.deepEqual((await fresh).data, []);
});

test('different dates, verification filters and pages never share a dashboard request', async () => {
  const h = fixture();
  const filter = { fromDate: '2026-12-01', toDate: '2026-12-23', verificationStatuses: ['PENDING', 'VERIFIED'] };
  const reads = [h.api.getTeamConductedMeetings(filter, 0, 100), h.api.getTeamConductedMeetings(filter, 1, 100),
    h.api.getTeamConductedMeetings({ ...filter, verificationStatuses: ['VERIFIED'] }, 0, 100),
    h.api.getTeamConductedMeetings({ ...filter, fromDate: '2026-01-01' }, 0, 100)];
  await tick(); assert.equal(h.requests.length, 4);
  h.requests.forEach(request => request.reply({ content: [], totalElements: 0 }));
  await Promise.all(reads);
});

test('cancelling one consumer leaves the shared request running for the other', async () => {
  const h = fixture(), one = new AbortController(), two = new AbortController();
  const first = h.api.getSalesTeamMembers(one.signal), second = h.api.getSalesTeamMembers(two.signal);
  await tick(); assert.equal(h.requests.length, 1);
  const cancelled = assert.rejects(first, error => error.name === 'AbortError');
  one.abort(); await cancelled;
  assert.equal(h.requests[0].init.signal.aborted, false);
  h.requests[0].reply([{ employeeId: 1 }]);
  assert.equal((await second).data[0].employeeId, 1);
});

test('cancelling every consumer aborts the shared transport and allows a clean retry', async () => {
  const h = fixture(), one = new AbortController(), two = new AbortController();
  const first = h.api.getSalesTeamMembers(one.signal), second = h.api.getSalesTeamMembers(two.signal);
  const done = [assert.rejects(first, error => error.name === 'AbortError'), assert.rejects(second, error => error.name === 'AbortError')];
  await tick(); one.abort(); two.abort(); await Promise.all(done);
  assert.equal(h.requests[0].init.signal.aborted, true);
  const retry = h.api.getSalesTeamMembers(); await tick(); assert.equal(h.requests.length, 2);
  h.requests[1].reply([]); await retry;
});

test('session changes abort old dashboard reads and never reuse another account response', async () => {
  const h = fixture();
  const previous = h.api.getSalesTeamMembers();
  const cancelled = assert.rejects(previous, error => error.name === 'AbortError');
  await tick(); h.switchSession(); await cancelled;
  const current = h.api.getSalesTeamMembers(); await tick();
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[0].init.headers.Authorization, 'Bearer token-A');
  assert.equal(h.requests[1].init.headers.Authorization, 'Bearer token-B');
  h.requests[1].reply([{ employeeId: 2 }]);
  assert.equal((await current).data[0].employeeId, 2);
});

test('failed shared reads keep the backend error and are removed before retry', async () => {
  const h = fixture();
  const one = h.api.getSalesTeamMembers(), two = h.api.getSalesTeamMembers();
  const done = [assert.rejects(one, /Backend unavailable/), assert.rejects(two, /Backend unavailable/)];
  await tick(); h.requests[0].reply(null, 500); await Promise.all(done);
  const retry = h.api.getSalesTeamMembers(); await tick(); assert.equal(h.requests.length, 2);
  h.requests[1].reply([]); await retry;
});

test('non-dashboard requests preserve their original independent transport behavior', async () => {
  const h = fixture();
  const reads = [h.api.getMeetings(), h.api.getMeetings()];
  await tick(); assert.equal(h.requests.length, 2);
  h.requests.forEach(request => request.reply([])); await Promise.all(reads);
});


test('RM-TL prospect list preserves RM/SC scope and server pagination without SM-only filtering', async () => {
  const h = fixture();
  const result = h.api.getRmTlProspects({ scEmployeeId: 87 }, 2, 50);
  await tick();
  assert.ok(h.requests[0].url.endsWith('/v1/meetings/dashboard/prospects?page=2&size=50'));
  assert.deepEqual(JSON.parse(h.requests[0].init.body), { bucket: 'ALL', scEmployeeId: 87 });
  h.requests[0].reply({ content: [{ leadCode: 'L1' }], totalElements: 101, totalPages: 3 });
  assert.equal((await result).data.totalElements, 101);
});


test('RM-TL clients use body pagination and rmId/scId, without legacy work-follow or SM filters', async () => {
  const h = fixture();
  for (const filter of [{ page: 0, size: 50 }, { page: 2, size: 50, rmId: 86 }, { page: 1, size: 50, scId: 87, clientStatus: 'ACTIVE' }]) {
    const read = h.api.getRmTlClients(filter);
    await tick();
    const request = h.requests.at(-1);
    assert.ok(request.url.endsWith('/v1/meetings/dashboard/clients'));
    assert.deepEqual(JSON.parse(request.init.body), filter);
    request.reply({ content: [], totalElements: 0, totalPages: 0 });
    await read;
  }
});

test('RM-TL summary sends distinct contact-recency week thresholds', async () => {
  const h = fixture();
  const reads = [h.api.getRmTlDashboardSummary({ notMetWeeks: 8 }), h.api.getRmTlDashboardSummary({ notMetWeeks: 12 })];
  await tick();
  assert.equal(h.requests.length, 2);
  assert.deepEqual(h.requests.map(request => JSON.parse(request.init.body)), [{ notMetWeeks: 8 }, { notMetWeeks: 12 }]);
  h.requests.forEach(request => request.reply({ combinedTeamClientMetrics: { contactRecency: { clientsNotMet: 2 } } }));
  await Promise.all(reads);
});


test('RM-TL client details use the authorized read-only numeric-ID 360 endpoint', async () => {
  const h=fixture();const read=h.api.getRmTlClient360(10);await tick();
  assert.ok(h.requests[0].url.endsWith('/v1/meetings/dashboard/clients/10/360'));
  assert.equal(h.requests[0].init.body,undefined);
  h.requests[0].reply({client:{clientId:10,clientCode:'C10'},meetings:[]});
  assert.equal((await read).data.client.clientId,10);
  await assert.rejects(h.api.getRmTlClient360(NaN),/identity is unavailable/);assert.equal(h.requests.length,1);
});
