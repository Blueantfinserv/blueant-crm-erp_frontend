const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const path = require('node:path');
function load(file, deps = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function('exports', 'require', code)(exports, name => deps[name]);
  return exports;
}
const business = load('businessGenerated.ts');
const { cumulativeBusinessTargets } = load('dashboardTargets.ts', { './businessGenerated': business });
const entry = (date, amount, category = 'sip') => ({ date, amount, category, client: 'A' });
test('shortfall compounds, surplus gives no future credit, and current week stays fixed', () => {
  const entries = [entry('2026-11-28', 15000), entry('2026-12-01', 20000), entry('2026-12-08', 50000)];
  const target = day => cumulativeBusinessTargets('RELATIONSHIP_MANAGER', entries, new Date(2026, 11, day)).sip;
  assert.equal(target(0), 35000);
  assert.equal(target(7), 40000);
  assert.equal(target(9), 40000);
  assert.equal(target(14), 25000);
});
test('SIP and lumpsum remain separate; missing amounts do not invent debt', () => {
  const targets = cumulativeBusinessTargets('SALES_COORDINATOR', [entry('2026-11-28', null)], new Date(2026, 10, 30));
  assert.equal(targets.sip, null);
  assert.equal(targets.lumpsum, 400000);
});
test('business before 28 November never creates target credit', () => {
  assert.equal(cumulativeBusinessTargets('RELATIONSHIP_MANAGER', [entry('2026-11-27', 999999)], new Date(2026, 10, 28)).sip, 25000);
});
