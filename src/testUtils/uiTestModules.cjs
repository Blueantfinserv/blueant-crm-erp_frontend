const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Screen unit tests inspect native element trees without rendering child
// components. Keep that boundary while shared primitives are tested separately.
const tokens = {};
new Function('exports', ts.transpileModule(fs.readFileSync(path.join(__dirname, '../theme/designTokens.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText)(tokens);

exports.withUiModules = original => request => {
  if (typeof request === 'string' && /\/theme\/shadow$/.test(request)) return { platformShadow: style => style };
  if (typeof request === 'string' && /\/theme\/designTokens$/.test(request)) return tokens;
  if (typeof request === 'string' && /\/ui\/(Button|Input|DropdownControls|Surface|Badge)$/.test(request)) {
    let native;
    try { native = original('react-native'); } catch { native = {}; }
    return { Button: native.Pressable ?? 'Pressable', Input: native.TextInput ?? 'TextInput',
      DropdownTrigger: native.Pressable ?? 'Pressable', DropdownOption: native.Pressable ?? 'Pressable',
      Surface: native.View ?? 'View', Badge: native.View ?? 'View' };
  }
  return original(request);
};
exports.uiTestTokens = tokens;
