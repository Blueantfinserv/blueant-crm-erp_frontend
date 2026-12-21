const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const failures = [];
let files = 0, sharedImports = 0;
function visitDirectory(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { if (!entry.name.startsWith('__') && entry.name !== 'testUtils') visitDirectory(file); continue; }
    if (!file.endsWith('.tsx')) continue;
    files++;
    const source = fs.readFileSync(file, 'utf8');
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const primitive = file.includes(path.join('components', 'ui'));
    for (const statement of ast.statements) {
      if (!ts.isImportDeclaration(statement)) continue;
      const request = statement.moduleSpecifier.text;
      if (/\/components\/ui\/|\.\/ui\//.test(request)) sharedImports++;
      if (primitive && /\/(?:api|services|context|modules)\//.test(request)) failures.push(`${file}: business dependency ${request}`);
      if (primitive) continue;
      if (/\/components\/ui\/Input$|\.\/Input$/.test(request)) {
        const bindings = statement.importClause?.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
          for (const binding of bindings.elements) {
            if ((binding.propertyName ?? binding.name).text !== 'Input') continue;
            const localName = binding.name.text;
            const inspectSearchInput = node => {
              const isInput = (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))
                && node.tagName.getText(ast) === localName;
              if (isInput && node.attributes.properties.some(attribute => {
                if (!ts.isJsxAttribute(attribute)) return false;
                return /search/i.test(attribute.initializer?.getText(ast) ?? '');
              })) failures.push(`${file}: use the shared SearchField component for search queries`);
              return ts.forEachChild(node, inspectSearchInput);
            };
            inspectSearchInput(ast);
          }
        }
      }
      if (request !== 'react-native') continue;
      const bindings = statement.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings)) continue;
      for (const binding of bindings.elements) {
        if (binding.isTypeOnly || !['Pressable', 'TextInput'].includes((binding.propertyName ?? binding.name).text)) continue;
        const localName = binding.name.text;
        const rendersNative = node => ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(ast) === localName)
          || ts.forEachChild(node, rendersNative);
        if (rendersNative(ast)) failures.push(`${file}: use the shared ${localName === 'Pressable' ? 'Button' : 'Input'} component`);
      }
    }
  }
}
visitDirectory('src');
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log(`UI boundaries passed: ${files} TSX files, ${sharedImports} shared UI imports; no native button/input bypasses or UI business dependencies.`);
