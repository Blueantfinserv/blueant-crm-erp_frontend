const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const members = [{ employeeId: 1, roleCode: 'RELATIONSHIP_MANAGER' }, { employeeId: 2, roleCode: 'SALES_COORDINATOR' }];
const settle = () => new Promise(resolve => setImmediate(resolve));
function harness() {
  const states = [], effects = [], calls = []; let cursor = 0;
  const module = loadTs('src/screens/salesTeam/useRmTlClientCreated.ts', {
    react: { useState: initial => { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => states[i] = typeof value === 'function' ? value(states[i]) : value]; }, useEffect: effect => effects.push(effect) },
    'src/api/meeting.ts': { meetingApi: { getRmTlClientAnalytics: (filter, signal) => new Promise((resolve, reject) => calls.push({ filter, signal, resolve, reject })) } },
    'src/services/SecureStorageService.ts': { SecureStorageService: { getSessionScope: () => 'session' } },
    'src/screens/salesTeam/taskSelectors.ts': { teamCalendarDate: () => '2026-12-28' },
  });
  return { ...module, effects, calls, render: (id, loading = false, error = null) => { cursor = 0; return module.useRmTlClientCreated(86, members, id, loading, error); } };
}
const data = () => ({ scope: { calendarYear: 2026, anchorDate: '2026-12-28' }, convertedLeads: { thisWeek: 0, thisMonth: 2, lastMonth: 1 }, clientTrendMonthly: Array.from({ length: 12 }, (_, index) => ({ month: `2026-${String(index + 1).padStart(2, '0')}`, distinctConvertedLeads: index === 11 ? 2 : 0, isFuture: false })) });

test('RM-TL targets combine RM and SC and follow the selected member', () => {
 const h = harness();
 assert.deepEqual(h.render().metrics.map(metric => metric.target), [4,4,4]);
 for (const id of [1,2]) assert.deepEqual(h.render(id).metrics.map(metric => metric.target), [2,2,2]);
 for (const result of [h.render(undefined,true), h.render(undefined,false,'Roster unavailable'), h.render(999)]) {
  assert.ok(result.metrics.every(metric => metric.target === undefined));
 }
});
test('one analytics request supplies period counts and the full-year client trend', async () => {
  const h = harness(); h.render(); const stop = h.effects[0]();
  assert.deepEqual(h.calls[0].filter, { year: 2026, anchorDate: '2026-12-28', rmEmployeeIds: [1], scEmployeeIds: [2] });
  h.calls[0].resolve({ data: data() }); await settle();
  const result = h.render(); assert.deepEqual(result.metrics.map(x => x.value), [0, 2, 1]);
  assert.equal(result.trend.points.length, 12); assert.equal(result.trend.points[11].count, 2); assert.equal(result.trendError, undefined); assert.equal(h.calls.length, 1); stop();
});
test('selected SC changes scope and ignores a late previous RM response', async () => {
  const h = harness(); h.render(1); const stop = h.effects[0](); stop();
  h.render(2); h.effects.at(-1)(); assert.equal(h.calls[1].filter.scEmployeeId, 2);
  h.calls[1].resolve({ data: data() }); await settle(); h.calls[0].resolve({ data: { convertedLeads: { thisMonth: 999 } } }); await settle();
  assert.equal(h.render(2).metrics[1].value, 2); assert.equal(h.render(1).metrics[1].value, '\u2014');
});
test('missing values remain unavailable and future months never show returned counts', () => {
  const h = harness(); const input = data(); input.convertedLeads.thisWeek = null;
  let selected = h.selectRmTlClientCreated(input, '2026-05-01');
  assert.equal(selected.metrics[0].value, '\u2014'); assert.ok(selected.countError); assert.equal(selected.trend.points[11].count, null);
  input.clientTrendMonthly.pop(); selected = h.selectRmTlClientCreated(input, '2026-12-28'); assert.ok(selected.trendError);
});
test('authorization errors are displayed and retry starts a new request', async () => {
  const h = harness(); h.render(); h.effects[0](); h.calls[0].reject(new Error('Access Denied')); await settle();
  const result = h.render(); assert.equal(result.error, 'Access Denied'); assert.equal(result.metrics[0].value, '\u2014');
  result.retry(); h.render(); h.effects.at(-1)(); assert.equal(h.calls.length, 2);
});
test('roster failures and unauthorized members do not issue analytics requests', async () => {
  const h = harness(); h.render(undefined, true); h.effects[0](); assert.equal(h.calls.length, 0);
  h.render(999); h.effects.at(-1)(); await settle(); assert.equal(h.calls.length, 0); assert.match(h.render(999).error, /unavailable/);
});
test('server failures identify the analytics API and HTTP status without showing zero', async () => {
  const h = harness(); h.render(); h.effects[0]();
  h.calls[0].reject(Object.assign(new Error('An unexpected error occurred'), { code: '500' })); await settle();
  const result = h.render(); assert.match(result.error, /RM-TL analytics API failed \(HTTP 500\)/);
  assert.equal(result.metrics[0].value, '\u2014'); assert.ok(result.trend.points.every(point => point.count === null));
});
