const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const fixture = getTeamProspects => {
  let clear;
  const store = loadTs('src/screens/salesTeam/teamProspectStore.ts', {
    'src/api/meeting.ts': { meetingApi: { getTeamProspects } },
    'src/services/SecureStorageService.ts': { SecureStorageService: { getSessionScope: () => 'session', subscribeSessionChanges: fn => { clear = fn; } } },
  });
  return { ...store, logout: () => clear() };
};
const pageData = (page, size, total) => ({ data: { content: Array.from({ length: Math.max(0, Math.min(size, total - page * size)) }, (_, index) => ({ leadId: page * size + index + 1 })), pageNumber: page, pageSize: size, totalElements: total, totalPages: Math.ceil(total / size) } });
test('397 prospects load in four requests with identical atomic cache publication', async () => {
  const calls = []; let active = 0, peak = 0;
  const store = fixture(async (filter, page, size, signal) => {
    calls.push({ filter, page, size, signal }); peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve)); active--;
    return pageData(page, size, 397);
  });
  const published = []; store.subscribeTeamProspects(() => published.push(store.getTeamProspects('A').prospects?.length));
  const loading = store.loadTeamProspects('A'); assert.equal(store.getTeamProspects('A').prospects, null);
  await loading; assert.equal(store.getTeamProspects('A').prospects.length, 397); assert.equal(calls.length, 4); assert.equal(peak, 3);
  assert.deepEqual(published, [undefined, 397]);
  const originalNow = Date.now;
  Date.now = () => originalNow() + 120_000;
  try { await store.loadTeamProspects('A'); } finally { Date.now = originalNow; }
  assert.equal(calls.length, 4);
});
test('team-wide prospect pages do not mistake the team leader user ID for an SM ID', async () => {
  const calls = [];
  const store = fixture(async (filter, page, size) => {
    calls.push(filter);
    return pageData(page, size, 101);
  });
  await store.loadTeamProspects('test-team-session');
  assert.equal(calls.length, 2);
  assert.ok(calls.every(filter => !Object.hasOwn(filter, 'smEmployeeId') && !Object.hasOwn(filter, 'smTlEmployeeId')));
});
test('Server page-size cap is respected and partial failure never publishes incomplete counts', async () => {
  const calls = [];
  const store = fixture(async (_, page, requested) => { calls.push(requested); return pageData(page, 50, 397); });
  await store.loadTeamProspects('A'); assert.equal(calls.length, 8); assert.equal(calls[0], 100); assert.ok(calls.slice(1).every(size => size === 50));
  const failed = fixture(async (_, page) => { if (page === 2) throw new Error('Network failed'); return pageData(page, 100, 397); });
  await failed.loadTeamProspects('A'); assert.equal(failed.getTeamProspects('A').prospects, null); assert.match(failed.getTeamProspects('A').error, /Network failed/);
});
test('Inconsistent pages and duplicate rows fail rather than displaying partial totals', async () => {
  for (const mode of ['changed', 'duplicates']) {
    const store = fixture(async (_, page) => {
      const result = pageData(page, 100, 150);
      if (page && mode === 'changed') result.data.totalElements++;
      if (page && mode === 'duplicates') result.data.content[0].leadId = 1;
      return result;
    });
    await store.loadTeamProspects('A'); assert.equal(store.getTeamProspects('A').prospects, null); assert.ok(store.getTeamProspects('A').error);
  }
});
test('Session changes abort requests and prevent stale data leaking to another account', async () => {
  let finish, signal;
  const store = fixture((_, page, size, abort) => { signal = abort; return new Promise(resolve => { finish = resolve; }); });
  const loading = store.loadTeamProspects('A'); store.logout(); assert.equal(signal.aborted, true);
  finish(pageData(0, 100, 1)); await loading;
  assert.equal(store.getTeamProspects('A').prospects, null); assert.equal(store.getTeamProspects('B').prospects, null);
});


test('hard page-size limits preserve every prospect without making invalid requests', async () => {
  const results=[];
  for (const cap of [50,100]) {
    let requests=0,active=0,peak=0;
    const store=fixture(async(_,page,size)=>{
      assert.ok(size<=100); requests++; peak=Math.max(peak,++active);
      await new Promise(resolve=>setImmediate(resolve)); active--;
      return pageData(page,Math.min(cap,size),1701);
    });
    await store.loadTeamProspects('batch-comparison');
    const snapshot=store.getTeamProspects('batch-comparison');
    assert.equal(snapshot.error,null); assert.equal(snapshot.prospects.length,1701);
    assert.ok(peak<=3);
    results.push({requests,rows:snapshot.prospects});
  }
  assert.deepEqual(results[0].rows,results[1].rows);
  assert.equal(results[0].requests,35); assert.equal(results[1].requests,18);
});
