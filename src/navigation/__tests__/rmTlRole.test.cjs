const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const loadTs = relativePath => {
  const source = fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', output)(() => ({}), exports);
  return exports;
};

const { normalizeAuthRole } = loadTs('src/types/auth.ts');
const { getRoleExperience } = loadTs('src/navigation/roleExperience.ts');
const { getRoleNavigationConfig } = loadTs('src/navigation/navigationConfig.ts');

test('RM_TL login role accepts backend codes and the displayed role name', () => {
  assert.equal(normalizeAuthRole('RM_TL'), 'RM_TL');
  assert.equal(normalizeAuthRole('ROLE_RM_TL'), 'RM_TL');
  assert.equal(normalizeAuthRole('Relationship Manager Team Leader'), 'RM_TL');
});

test('RM_TL retains its own role experience and navigation', () => {
  assert.equal(getRoleExperience('RM_TL'), 'UNAVAILABLE');
  assert.deepEqual(getRoleNavigationConfig('RM_TL'), {
    role: 'RM_TL',
    title: 'RM Team Leader',
    subtitle: 'The RM Team Leader dashboard will be enabled separately.',
    menuItems: [],
  });
});


test('RM-TL dashboard route replaces Coming Soon with the shared SM-TL UI-only dashboard', () => {
  const app = fs.readFileSync(path.join(process.cwd(), 'App.tsx'), 'utf8');
  const branch = app.slice(app.indexOf("if (backendRole === 'RM_TL' && auth.user)"), app.indexOf("if (backendRole === 'SM_TL' && auth.user)"));
  assert.match(branch, /<SalesTeamLeaderDashboard[^>]*uiOnly/);
  assert.doesNotMatch(branch, /ComingSoon/);
  assert.doesNotMatch(branch, /scrollable: false/);
});
