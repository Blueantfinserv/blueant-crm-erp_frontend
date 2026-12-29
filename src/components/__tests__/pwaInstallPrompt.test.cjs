const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { uiTestTokens } = require('../../testUtils/uiTestModules.cjs');

function harness(userAgent) {
  const states = [], effects = [], events = new Map(), timers = new Map(), elements = [];
  let cursor = 0, timer = 0;
  const storage = new Map();
  const navigator = { userAgent, platform: 'Win32', maxTouchPoints: 0 };
  const window = {
    navigator, matchMedia: () => ({ matches: false }),
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    addEventListener: (name, callback) => events.set(name, callback), removeEventListener: name => events.delete(name),
    setTimeout: callback => { timers.set(++timer, callback); return timer; }, clearTimeout: id => timers.delete(id),
  };
  const document = {
    baseURI: 'https://example.test/app/', scripts: [],
    head: { appendChild: element => elements.push(element) }, createElement: tagName => ({ tagName }),
    querySelector: selector => elements.find(element => selector.includes(`name="${element.name}"`) || selector.includes(`rel="${element.rel}"`)),
  };
  const exported = {};
  const code = ts.transpileModule(fs.readFileSync('src/components/PwaInstallPrompt.web.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function('require', 'exports', 'window', 'document', 'navigator', code)(name => {
    if (name === 'react') return {
      useRef: initial => { const index = cursor++; return states[index] ??= { current: initial }; },
      useState: initial => { const index = cursor++; if (!(index in states)) states[index] = initial; return [states[index], value => { states[index] = value; }]; },
      useEffect: callback => effects.push(callback),
    };
    if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
    if (name === 'react-native') return { Modal: 'Modal', Text: 'Text', View: 'View', StyleSheet: { create: value => value } };
    if (name.endsWith('/designTokens')) return uiTestTokens;
    if (name.endsWith('/theme')) return { theme: { colors: {}, shadow: { card: {} } } };
    if (name.endsWith('/pwaIconRevision')) return { PWA_ICON_REVISION: 'test' };
    return { Surface: 'Surface', Button: 'Pressable' };
  }, exported, window, document, navigator);
  return { effects, events, timers, elements, render: () => { cursor = 0; return exported.PwaInstallPrompt(); } };
}
function nodes(node) { return !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)]; }

test('desktop preserves native install behavior and supplies standard plus Apple mobile metadata', () => {
  const h = harness('Mozilla Windows Chrome'); h.render(); const cleanup = h.effects[0]();
  let prevented = false;
  h.events.get('beforeinstallprompt')({ preventDefault: () => { prevented = true; } });
  assert.equal(prevented, false); assert.equal(h.timers.size, 0);
  assert.ok(h.elements.some(element => element.name === 'mobile-web-app-capable' && element.content === 'yes'));
  assert.ok(h.elements.some(element => element.name === 'apple-mobile-web-app-capable' && element.content === 'yes'));
  cleanup();
});

test('Android intercepts only for its offered install action and prompts after the user clicks Install', async () => {
  const h = harness('Mozilla Android Chrome'); h.render(); const cleanup = h.effects[0]();
  let prevented = false, prompted = 0;
  h.events.get('beforeinstallprompt')({ preventDefault: () => { prevented = true; }, prompt: async () => { prompted++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  assert.equal(prevented, true); assert.equal(prompted, 0);
  [...h.timers.values()][0]();
  const tree = h.render(); assert.equal(tree.props.visible, true);
  nodes(tree).find(node => node.type === 'Pressable' && node.props.children?.props?.children === 'Install').props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(prompted, 1);
  cleanup();
});
