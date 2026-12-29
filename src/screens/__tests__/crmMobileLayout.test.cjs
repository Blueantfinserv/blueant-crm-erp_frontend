const { uiTestTokens } = require('../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('src/screens/CrmOnboardingScreen.tsx', 'utf8');
const parsed = ts.createSourceFile('crm.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const hook = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'useCrmStyles').getText(parsed);
const styleStatement = parsed.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText(parsed) === 'styles')).getText(parsed);
let width = 375;
const exportsObject = {};
const code = ts.transpileModule(`${styleStatement}\n${hook}\nexports.api = { useCrmStyles, styles };`, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
new Function('exports', 'StyleSheet', 'theme', 'useWindowDimensions', 'palette', 'fontTokens', 'platformShadow', code)(exportsObject, { create: s => s }, { colors: { text: '#000' } }, () => ({ width }), uiTestTokens.palette, uiTestTokens.fontTokens, style => style);
test('narrow CRM view keeps controls and cards within the available width', () => {
  for (width of [320, 375, 430]) {
    const s = exportsObject.api.useCrmStyles();
    assert.equal(s.field.flexBasis, '100%');
    assert.equal(s.card.minWidth, 0);
    assert.equal(s.card.width, '100%');
    assert.equal(s.headerPickerShell.width, '100%');
    assert.equal(s.tab.flex, 0);
    assert.equal(s.panelHeading.flexDirection, 'column');
    assert.equal(s.documentUploadCard.minWidth, 0);
  }
});
test('desktop keeps the original CRM styles', () => {
  width = 1280;
  assert.equal(exportsObject.api.useCrmStyles(), exportsObject.api.styles);
});
