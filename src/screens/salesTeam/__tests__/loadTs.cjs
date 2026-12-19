const { withUiModules } = require('../../../testUtils/uiTestModules.cjs');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
exports.loadTs = (entry, mocks = {}) => {
  const cache = new Map();
  const load = file => {
    const absolute = path.resolve(file);
    for (const [key, mock] of Object.entries(mocks)) if (path.resolve(key) === absolute) return mock;
    if (cache.has(absolute)) return cache.get(absolute);
    const output = {};
    cache.set(absolute, output);
    const code = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText;
    new Function('require', 'exports', code)(withUiModules(name => {
      if (name in mocks) return mocks[name];
      if (!name.startsWith('.')) return require(name);
      const base = path.resolve(path.dirname(absolute), name);
      return load([base, base + '.ts', base + '.tsx'].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile()));
    }), output);
    return output;
  };
  return load(entry);
};
