const { getApiErrorMessage } = require('../../screens/salesTeam/__tests__/loadTs.cjs').loadTs('src/api/apiErrorMessage.ts');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function harness(responses) {
  let now = 1000;
  let token = 'session';
  const calls = [];
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync('src/api/clientMeeting.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const imports = name => name.includes('SecureStorageService') ? { SecureStorageService: { getToken: async () => token } }
    : name.includes('authenticatedRequest') ? { requestWithSessionRefresh: async (token, request) => request(token) }
    : { getApiErrorMessage, publishClientMeetingChange() {} };
  new Function('require', 'exports', 'fetch', 'Date', 'setTimeout', code)(imports, exports, async (url, init) => {
    calls.push({ url, now, signal: init?.signal, method: init?.method, body: init?.body });
    const response = responses.shift();
    return (typeof response === 'function' ? response(init) : response) ?? { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ success: true, data: { meetingCode: 'M1' } }) };
  }, { now: () => now, parse: Date.parse }, fn => { now += 200; fn(); });
  return { api: exports.clientMeetingApi, calls, advance: ms => { now += ms; }, scope: value => { token = value; } };
}

test('client meeting reads deduplicate concurrent calls without artificial delays', async () => {
  const h = harness([]);
  await Promise.all([h.api.getMeeting('M1'), h.api.getMeeting('M1'), h.api.getMeeting('M2')]);
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].now, h.calls[0].now);
});

test('429 pauses queued reads, respects Retry-After, and allows recovery', async () => {
  const h = harness([{ ok: false, status: 429, headers: { get: () => '120' }, json: async () => null }]);
  await assert.rejects(h.api.getMeeting('M1'), error => error.status === 429);
  await assert.rejects(h.api.getMeeting('M2'), error => error.status === 429);
  assert.equal(h.calls.length, 1);
  h.advance(61_000);
  await assert.rejects(h.api.getMeeting('M3'), error => error.status === 429);
  assert.equal(h.calls.length, 1);
  h.advance(60_000);
  await h.api.getMeeting('M3');
  assert.equal(h.calls.length, 2);
});


test('four reads start together while additional reads wait for a slot', async () => {
  const releases = [];
  const response = () => new Promise(resolve => releases.push(() => resolve({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ success: true, data: {} }) })));
  const h = harness(Array.from({ length: 6 }, () => response));
  const loading = Promise.all(Array.from({ length: 6 }, (_, i) => h.api.getMeeting(`M${i}`)));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.length, 4);
  releases.splice(0).forEach(release => release());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.length, 6);
  releases.splice(0).forEach(release => release());
  await loading;
});

const success = data => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ success: true, data }) });

test('client verification POST search keeps its own contract and forwards filter arrays, paging and sort', async () => {
  const result={content:[],pageNumber:3,pageSize:100,totalElements:0,totalPages:0};
  const h=harness([success(result)]);
  const body={verificationStatus:'VERIFIED',employeeCodes:['RM1','SC1'],employeeRoles:['RM','SC'],aloneWith:['SOMEONE'],meetingConducted:['CONDUCTED'],fromDate:'2026-12-01',toDate:'2026-12-04'};
  assert.deepEqual(await h.api.searchVerifications(body,3,100,undefined,['id,desc']),result);
  const call=h.calls[0],url=new URL(call.url);
  assert.ok(url.pathname.endsWith('/client-meetings/verification/search'));
  assert.equal(url.searchParams.get('page'),'3');assert.equal(url.searchParams.get('size'),'100');assert.equal(url.searchParams.get('sort'),'id,desc');
  assert.equal(call.method,'POST');assert.deepEqual(JSON.parse(call.body),body);
  await h.api.getVerifiedVerification(0,100);
  assert.ok(h.calls[1].url.endsWith('/client-meetings/verification/verified?page=0&size=100'));
  assert.equal(h.calls[1].method,undefined);
});

test('different signals and revisions share a resource; cancelling one leaves the other valid', async () => {
  let finish;
  const h = harness([() => new Promise(resolve => { finish = () => resolve(success({ meetingCode: 'M1' })); })]);
  const a = new AbortController(), b = new AbortController();
  const first = h.api.getMeeting('M1', a.signal, 'revision-A');
  const second = h.api.getMeeting('M1', b.signal, 'revision-B');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.length, 1);
  a.abort(); await assert.rejects(first, error => error.name === 'AbortError');
  assert.equal(h.calls[0].signal.aborted, false);
  finish(); assert.equal((await second).meetingCode, 'M1');
});

test('verification search uses POST with criteria and shares identical concurrent searches', async () => {
  const h = harness([success({ content: [], totalElements: 0, totalPages: 0 })]);
  await Promise.all([h.api.searchVerifications({ verificationStatus: 'VERIFIED', keyword: 'Alice' }), h.api.searchVerifications({ verificationStatus: 'VERIFIED', keyword: 'Alice' })]);
  assert.equal(h.calls.length, 1);
  assert.ok(h.calls[0].url.endsWith('/verification/search?page=0&size=100'));
  assert.equal(h.calls[0].method, 'POST');
  assert.deepEqual(JSON.parse(h.calls[0].body), { verificationStatus: 'VERIFIED', keyword: 'Alice' });
});

test('business options use backend endpoint, preserve values and reject invalid/empty lists', async () => {
  const options = ['Bank Change / Update', 'SIP STP Start', 'Redeem'];
  const h = harness([success([...options, 'Redeem', '']), success({ invalid: true }), success([])]);
  assert.deepEqual(await h.api.getBusinessOptions(), options);
  assert.ok(h.calls[0].url.endsWith('/v1/client-meetings/verification/business-options'));
  await assert.rejects(h.api.getBusinessOptions(), /could not be loaded/);
  await assert.rejects(h.api.getBusinessOptions(), /No business options/);
});


test('PC revision cache reuses unchanged details, expires, invalidates and stays scoped to the session', async () => {
  const h = harness([]);
  await h.api.getMeeting('M1', undefined, 'version1');
  await h.api.getMeeting('M1', undefined, 'version1');
  assert.equal(h.calls.length, 1);
  await h.api.getMeeting('M1', undefined, 'version2');
  assert.equal(h.calls.length, 2);
  h.advance(300001); await h.api.getMeeting('M1', undefined, 'version2');
  assert.equal(h.calls.length, 3);
  h.api.clearCoordinatorCache(); await h.api.getMeeting('M1', undefined, 'version2');
  assert.equal(h.calls.length, 4);
  h.scope('another-session'); await h.api.getMeeting('M1', undefined, 'version2');
  assert.equal(h.calls.length, 5);
});

test('queued cancellation makes no network request and does not consume a read slot', async () => {
  const releases = [];
  const h = harness(Array.from({ length: 4 }, () => () => new Promise(resolve => releases.push(() => resolve(success({ meetingCode: 'M' }))))));
  const active = Promise.all(Array.from({ length: 4 }, (_, i) => h.api.getMeeting(`M${i}`)));
  await new Promise(resolve => setImmediate(resolve));
  const controller = new AbortController();
  const cancelled = h.api.getMeeting('queued', controller.signal);
  await new Promise(resolve => setImmediate(resolve)); controller.abort();
  await assert.rejects(cancelled, error => error.name === 'AbortError');
  assert.equal(h.calls.length, 4);
  releases.forEach(release => release()); await active;
  await h.api.getMeeting('after'); assert.equal(h.calls.length, 5);
});

test('active cancellation reaches fetch and replacement requests never reuse aborted reads', async () => {
  const h = harness([init => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))))]);
  const controller = new AbortController();
  const cancelled = h.api.getMeeting('M1', controller.signal, 'v1');
  await new Promise(resolve => setImmediate(resolve)); controller.abort();
  await assert.rejects(cancelled, error => error.name === 'AbortError');
  assert.equal(h.calls[0].signal.aborted, true);
  await h.api.getMeeting('M1', new AbortController().signal, 'v1');
  assert.equal(h.calls.length, 2);
});


test('successful verification invalidates cached PC reads even if the response omits clientCode', async () => {
  const h = harness([]);
  await h.api.getMeeting('M1', undefined, 'revision');
  await h.api.verify('M1', { businessGenerated: 'NO' });
  await h.api.getMeeting('M1', undefined, 'revision');
  assert.equal(h.calls.length, 3);
});
