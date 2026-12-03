const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const out = {};
new Function('exports', ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, 'businessGeneratedCache.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(out);
const { BusinessGeneratedCache } = out;
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };

test('navigation joins in-flight business reads and revisits read synchronously from cache', async () => {
  const cache = new BusinessGeneratedCache();
  const slow = deferred(); let calls = 0;
  const read = async () => { calls++; return slow.promise; };
  const first = cache.load('RM1', '2026-12-03', read);
  // Component unmount does not own or cancel this request.
  const second = cache.load('RM1', '2026-12-03', read);
  assert.strictEqual(first, second);
  slow.resolve([{ meetingCode: 'M1' }]); await first;
  assert.equal(cache.peek('RM1')[0].meetingCode, 'M1');
  assert.equal(cache.fresh('RM1', '2026-12-03'), true);
  await cache.load('RM1', '2026-12-03', read);
  assert.equal(calls, 1);
});
test('date rollover fetches again without clearing previously displayed business', async () => {
  const cache = new BusinessGeneratedCache();
  await cache.load('RM1', '2026-12-02', async () => [{ meetingCode: 'YESTERDAY' }]);
  const slow = deferred();
  const next = cache.load('RM1', '2026-12-03', async () => slow.promise);
  assert.equal(cache.peek('RM1')[0].meetingCode, 'YESTERDAY');
  assert.equal(cache.fresh('RM1', '2026-12-03'), false);
  slow.resolve([]); await next;
  assert.equal(cache.fresh('RM1', '2026-12-03'), true);
});
test('explicit refresh invalidates freshness and account changes clear private snapshots', async () => {
  const cache = new BusinessGeneratedCache();
  await cache.load('RM1', '2026-12-03', async () => [{ meetingCode: 'OLD' }]);
  cache.invalidate('RM1');
  assert.equal(cache.fresh('RM1', '2026-12-03'), false);
  assert.equal(cache.peek('RM1')[0].meetingCode, 'OLD');
  await cache.load('RM1', '2026-12-03', async () => [{ meetingCode: 'NEW' }]);
  cache.clear();
  assert.equal(cache.peek('RM1'), undefined);
  assert.equal(cache.peek('SC1'), undefined);
});
test('an aborted old account response cannot repopulate a cleared cache', async () => {
  const cache = new BusinessGeneratedCache(), slow = deferred();
  const pending = cache.load('RM1', '2026-12-03', async () => slow.promise);
  cache.clear(); slow.resolve([{ meetingCode: 'PRIVATE' }]);
  await assert.rejects(pending, /cancelled/);
  assert.equal(cache.peek('RM1'), undefined);
});
