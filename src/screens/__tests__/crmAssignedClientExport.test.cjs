const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '../crmAssignedClientExport.ts');
const exportsObject = {};
new Function('exports', ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exportsObject);

test('CRM assigned-client export contains only client name, Investwell ID, and PAN', () => {
  const result = exportsObject.buildCrmAssignedClientExport([
    { clientName: 'Asha Sharma', investwellId: 'INV-1001', panNumber: 'ABCDE1234F' },
    { clientName: 'Rahul Kumar' },
  ]);

  assert.deepEqual(result.headers, ['Client Name', 'Investwell ID', 'Client PAN']);
  assert.deepEqual(result.rows, [
    ['Asha Sharma', 'INV-1001', 'ABCDE1234F'],
    ['Rahul Kumar', undefined, undefined],
  ]);
});

test('Assigned Clients export button is hidden but its handler remains available in source', () => {
  const screen = fs.readFileSync(path.join(__dirname, '../CrmOnboardingScreen.tsx'), 'utf8');
  assert.match(screen, /\{\/\* Temporarily hidden; retain the export control for future use\.[\s\S]*accessibilityLabel="Export assigned clients to Excel"[\s\S]*\*\/\}/);
  assert.match(screen, /const exportCrmAssignedClients = async \(\) =>/);
});
