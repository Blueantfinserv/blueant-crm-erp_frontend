const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(getMeetings, getClients) {
  const states = [], effects = [], clientEnabled = []; let cursor = 0;
  const { useTeamMeetingCounts } = loadTs('src/screens/salesTeam/useTeamMeetingCounts.ts', {
    react: { useState: initial => { const i = cursor++; if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial; return [states[i], next => states[i] = typeof next === 'function' ? next(states[i]) : next]; }, useEffect: fn => effects.push(fn) },
    'src/screens/salesTeam/useTeamCreatedClients.ts':{useTeamCreatedClients:(_user,_day,enabled)=>{clientEnabled.push(enabled);return({records:[{leadId:1,clientCreatedDate:'2026-12-16'},{leadId:2,clientCreatedDate:'2026-12-16'}],error:null,reload:()=>{}})}},
    'src/api/meeting.ts': { meetingApi: { getTeamConductedMeetings: getMeetings, getTeamConversions: getClients } },
    'src/services/SecureStorageService.ts': { SecureStorageService: { subscribeSessionChanges: () => () => {} } },
    'src/screens/salesTeam/teamProspectStore.ts': { teamProspectScope: id => `session:${id}` },
  });
  return { effects, clientEnabled, render: (day = '2026-12-16', kind = 'meetings', enabled = true) => { cursor = 0; return useTeamMeetingCounts(81, day, kind, enabled); }, remount: () => { states.length = 0; effects.length = 0; } };
}
test('Meeting counts request only four single-row pages and preserve zero/cache on return', async () => {
  const calls = [];
  const h = fixture(async (...args) => { calls.push(args); return { data: { totalElements: args[0].fromDate === '2026-12-16' ? 0 : 19 } }; });
  assert.equal(h.render().counts.today.value, null); const cleanup = h.effects[0](); await tick();
  const counts = h.render().counts; assert.equal(counts.today.value, 0); assert.equal(counts.thisWeek.value, 19); assert.equal(counts.last4Weeks.value, 19);
  assert.equal(calls.length, 4); assert.ok(calls.every(args => args[1] === 0 && args[2] === 1)); cleanup();
  assert.deepEqual(calls[0][0], { fromDate: '2026-12-15', toDate: '2026-12-15', verificationStatuses: ['VERIFIED'] });
  assert.deepEqual(calls[1][0].verificationStatuses, ['PENDING', 'VERIFIED']);
  assert.ok(calls.filter((_, index) => index !== 1).every(args => args[0].verificationStatuses.join() === 'VERIFIED'));
  const originalNow = Date.now;
  Date.now = () => originalNow() + 120_000;
  h.remount(); assert.equal(h.render().counts.today.value, 0); const nextCleanup = h.effects[0](); await tick(); assert.equal(calls.length, 4); nextCleanup();
  Date.now = originalNow;
  h.remount(); assert.equal(h.render('2026-12-17').counts.today.value, null);
});
test('A failed interval does not erase successful counts, and retry fetches only the failed interval', async () => {
  let calls = 0, failed = true;
  const h = fixture(async range => { calls++; if (range.fromDate === '2026-11-19' && failed) throw new Error('Network'); return { data: { totalElements: 3 } }; });
  h.render(); const cleanup = h.effects[0](); await tick(); let result = h.render(); assert.equal(result.counts.today.value, 3); assert.equal(result.counts.last4Weeks.value, null); assert.equal(result.counts.last4Weeks.error, true);
  failed = false; cleanup(); result.retry(); h.render(); const retryCleanup = h.effects.at(-1)(); await tick(); assert.equal(calls, 5); assert.equal(h.render().counts.last4Weeks.value, 3); retryCleanup();
});
test('Aborted metadata requests never publish stale meeting counts', async () => {
  const finish = [];
  const h = fixture(() => new Promise(resolve => finish.push(resolve)));
  h.render(); const cleanup = h.effects[0](); cleanup(); finish.forEach(resolve => resolve({ data: { totalElements: 999 } })); await tick();
  assert.ok(Object.values(h.render().counts).every(count => count.value === null));
});

test('Clients Made derives all three counts from shared frontend records without conversion metadata requests',async()=>{
 let network=0;const h=fixture(async()=>{network++;return{data:{totalElements:99}}},async()=>{network++;throw new Error('Do not use conversion aggregate')});
 const value=h.render('2026-12-16','clients');const cleanup=h.effects[0]();await tick();assert.equal(value.counts.today.value,2);assert.equal(value.counts.thisWeek.value,2);assert.equal(value.counts.last4Weeks.value,2);assert.equal(network,0);cleanup?.();
});


test('parent-provided counts disable all child network loaders including client sources', async () => {
 let requests=0;const h=fixture(async()=>{requests++;return{data:{totalElements:0}}});
 h.render('2026-12-16','clients',false);
 h.effects.at(-1)();await tick();
 assert.equal(h.clientEnabled.at(-1),false);assert.equal(requests,0);
 h.render('2026-12-16','clients',true);
 assert.equal(h.clientEnabled.at(-1),true);
});
