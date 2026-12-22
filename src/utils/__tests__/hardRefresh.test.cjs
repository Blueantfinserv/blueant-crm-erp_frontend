const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

test('web refresh bypasses the cached document while preserving the deployment path, query and hash', async () => {
  let destination;
  const browser = { location: { href: 'https://example.com/blueant-crm-erp_frontend/?view=meetings&_refresh=old#details', replace: url => { destination = url; } } };
  Object.defineProperty(browser, 'localStorage', { get() { throw new Error('Refresh must not clear login storage'); } });
  const exports = {};
  new Function('window', 'exports', 'Date', compile('src/utils/hardRefresh.web.ts'))(browser, exports, { now: () => 12345 });
  await exports.hardRefresh();
  const url = new URL(destination);
  assert.equal(url.origin, 'https://example.com');
  assert.equal(url.pathname, '/blueant-crm-erp_frontend/');
  assert.equal(url.searchParams.get('view'), 'meetings');
  assert.deepEqual(url.searchParams.getAll('_refresh'), ['12345']);
  assert.equal(url.hash, '#details');
});

test('native refresh reloads the app through the installed Expo SDK', async () => {
  let calls = 0;
  const exports = {};
  new Function('require', 'exports', compile('src/utils/hardRefresh.ts'))(name => {
    assert.equal(name, 'expo');
    return { reloadAppAsync: async () => { calls++; } };
  }, exports);
  await exports.hardRefresh();
  assert.equal(calls, 1);
});
