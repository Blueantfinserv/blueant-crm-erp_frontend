const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function harness(responses) {
  let now = 1000;
  const calls = [];
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync('src/api/clientMeeting.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const imports = name => name.includes('SecureStorageService') ? { SecureStorageService: { getToken: async () => 'session' } }
    : name.includes('authenticatedRequest') ? { requestWithSessionRefresh: async (token, request) => request(token) }
    : { publishClientMeetingChange() {} };
  new Function('require', 'exports', 'fetch', 'Date', 'setTimeout', code)(imports, exports, async url => {
    calls.push({ url, now });
    const response = responses.shift();
    return (typeof response === 'function' ? response() : response) ?? { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ success: true, data: { meetingCode: 'M1' } }) };
  }, { now: () => now, parse: Date.parse }, fn => { now += 200; fn(); });
  return { api: exports.clientMeetingApi, calls, advance: ms => { now += ms; } };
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

test('business options use backend endpoint, preserve values and reject invalid/empty lists', async () => {
  const options = ['Bank Change / Update', 'SIP STP Start', 'Redeem'];
  const h = harness([success([...options, 'Redeem', '']), success({ invalid: true }), success([])]);
  assert.deepEqual(await h.api.getBusinessOptions(), options);
  assert.ok(h.calls[0].url.endsWith('/v1/client-meetings/verification/business-options'));
  await assert.rejects(h.api.getBusinessOptions(), /could not be loaded/);
  await assert.rejects(h.api.getBusinessOptions(), /No business options/);
});
