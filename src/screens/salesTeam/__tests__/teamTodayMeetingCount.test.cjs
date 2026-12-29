const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { loadTs } = require('./loadTs.cjs');
const periods = loadTs('src/screens/salesTeam/meetingPeriods.ts');
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const states = [], effects = [], requests = [], timers = new Map(), events = new Map();
  let cursor = 0, timerId = 0;
  const document = { visibilityState: 'visible', addEventListener: (event, callback) => events.set(event, callback), removeEventListener: event => events.delete(event) };
  const window = { addEventListener: (event, callback) => events.set(event, callback), removeEventListener: event => events.delete(event) };
  const exported = {};
  const code = ts.transpileModule(fs.readFileSync('src/screens/salesTeam/useTeamTodayMeetingCount.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  new Function('require', 'exports', 'setInterval', 'clearInterval', 'window', 'document', code)(name => {
    if (name === 'react') return {
      useState: initial => { const index = cursor++; if (!(index in states)) states[index] = initial; return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; },
      useEffect: effect => effects.push(effect),
    };
    if (name.endsWith('/meeting')) return { meetingApi: { getTeamConductedMeetings: (...args) => new Promise((resolve, reject) => requests.push({ args, reply: totalElements => resolve({ data: { totalElements } }), reject })) } };
    if (name.endsWith('/teamProspectStore')) return { teamProspectScope: user => `session:${user}` };
    if (name.endsWith('/meetingPeriods')) return periods;
    throw new Error(`Unexpected import ${name}`);
  }, exported, (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; }, id => timers.delete(id), window, document);
  return { effects, requests, timers, events, document, render: (memberId, enabled = true, scopeReady = true, userId = 701) => {
    cursor = 0;
    return exported.useTeamTodayMeetingCount(userId, '2026-12-23', memberId, enabled, scopeReady);
  } };
}

test('Today requests a fresh pending+verified total immediately, without waiting for historical records', async () => {
  const h = harness();
  assert.equal(h.render().count.value, null);
  const cleanup = h.effects[0]();
  assert.deepEqual(h.requests[0].args.slice(0, 3), [{ fromDate: '2026-12-23', toDate: '2026-12-23', verificationStatuses: ['PENDING', 'VERIFIED'] }, 0, 1]);
  h.requests[0].reply(9); await tick();
  assert.deepEqual(h.render().count, { value: 9, error: false });
  assert.equal(h.timers.size, 0); assert.equal(h.events.size, 0);
  cleanup(); assert.equal(h.timers.size, 0); assert.equal(h.events.size, 0);
});

test('Today has no automatic timer, focus or reconnect refresh; a fresh mount reloads it', async () => {
  const h = harness(); h.render(); const cleanup = h.effects[0]();
  h.requests[0].reply(5); await tick();
  h.render(); h.render();
  assert.equal(h.requests.length, 1);
  assert.equal(h.render().count.value, 5);
  assert.equal(h.timers.size, 0); assert.equal(h.events.size, 0);
  cleanup();
  const refreshed = harness(); refreshed.render(); const stop = refreshed.effects[0]();
  assert.equal(refreshed.requests.length, 1);
  refreshed.requests[0].reply(9); await tick();
  assert.equal(refreshed.render().count.value, 9);
  stop();
});

test('a selected member waits for roster validation and late responses cannot replace another scope', async () => {
  const h = harness(); h.render(10, true, false); h.effects[0]();
  assert.equal(h.requests.length, 0);
  h.render(10, true, true); const oldCleanup = h.effects.at(-1)();
  assert.equal(h.requests[0].args[0].smEmployeeId, 10);
  oldCleanup();
  h.render(20, true, true); const cleanup = h.effects.at(-1)();
  assert.equal(h.requests[1].args[0].smEmployeeId, 20);
  h.requests[1].reply(3); await tick();
  h.requests[0].reply(99); await tick();
  assert.deepEqual(h.render(20).count, { value: 3, error: false });
  cleanup();
});

test('missing totals fail visibly and retry accepts a genuine zero', async () => {
  const h = harness(); h.render(); const firstCleanup = h.effects[0]();
  h.requests[0].reply(undefined); await tick();
  const state = h.render(); assert.deepEqual(state.count, { value: null, error: true });
  firstCleanup(); state.retry(); h.render(); const cleanup = h.effects.at(-1)();
  h.requests[1].reply(0); await tick();
  assert.deepEqual(h.render().count, { value: 0, error: false });
  cleanup();
});

test('RM-TL UI-only dashboards do not mount the SM-TL Today request or timer', () => {
  const h = harness(); h.render(undefined, false); h.effects[0]();
  assert.equal(h.requests.length, 0); assert.equal(h.timers.size, 0);
});
