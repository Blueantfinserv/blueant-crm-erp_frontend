const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../ClientContactCycleChart.tsx'), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function harness(cycles, onSelectMetric) {
  let selected;
  const exports = {};
  const element = (type, props) => ({ type, props });
  const deps = {
    react: { useId: () => 'test-coverage', useRef: initial => ({ current: initial }), useState(initial) { selected ??= initial; return [selected, value => { selected = value; }]; } },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', StyleSheet: { create: x => x } },
    'react-native-paper': { Icon: 'Icon' },
    'react-native-svg': { __esModule: true, default: 'Svg', Path: 'Path', Circle: 'Circle', Line: 'Line', Rect: 'Rect', Defs: 'Defs', RadialGradient: 'RadialGradient', LinearGradient: 'SvgGradient', Stop: 'Stop', Text: 'SvgText', TSpan: 'TSpan' },
  };
  new Function('require', 'exports', output)(name => { assert.ok(deps[name], name); return deps[name]; }, exports);
  return () => {
    const nodes = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      nodes.push(node); visit(node.props?.children);
    }
    visit(exports.ClientContactCycleChart({ cycles, height: 100, onSelectMetric }));
    return nodes;
  };
}
test('defaults to current period, computes client coverage, and switches period metrics', () => {
  const current = Math.floor(new Date().getMonth() / 2);
  const cycles = Array.from({ length: 6 }, (_, index) => ({ label: `Period ${index}`, total: 28, unique: 23, notMet: 118 }));
  const other = (current + 1) % 6;
  cycles[other] = { label: 'Other', total: 12, unique: 5, notMet: 5 };
  const render = harness(cycles);
  let nodes = render();
  assert.equal(nodes.filter(n => n.type === 'Pressable' && n.props.accessibilityRole === 'tab')[current].props.accessibilityState.selected, true);
  assert.equal(nodes.find(n => n.props.accessibilityRole === 'progressbar').props.accessibilityValue.now, 23);
  assert.ok(nodes.some(n => n.type === 'TSpan' && n.props.children === '23'));
  assert.ok(nodes.some(n => n.type === 'TSpan' && n.props.children === `/${Math.ceil(141 * paceFunctions.getContactCyclePace(current).fraction)}`));
  assert.equal(nodes.find(n => n.props.accessibilityRole === 'progressbar').props.accessibilityValue.max,141);
  assert.ok(nodes.some(n => n.type === 'Path' && n.props.fill === 'url(#test-coverage-expected)'));
  assert.ok(nodes.some(n => n.type === 'Path' && n.props.fill === 'url(#test-coverage-actual)'));
  assert.ok(nodes.some(n => n.type === 'Circle' && n.props.fill === '#7C3AED'));
  assert.ok(!nodes.some(n => n.props.children === 'Client reach' || n.props.children === 'REACHED'));
  nodes.filter(n => n.type === 'Pressable' && n.props.accessibilityRole === 'tab')[other].props.onPress();
  nodes = render();
  assert.equal(nodes.find(n => n.props.accessibilityRole === 'progressbar').props.accessibilityValue.now, 5);
  assert.ok(nodes.some(n => n.props.children === '12'));
  const picker = nodes.find(n => n.type === 'ScrollView');
  assert.equal(picker.props.showsVerticalScrollIndicator, false);
  picker.props.onScroll({ nativeEvent: { contentOffset: { y: current * 32 } } });
  assert.equal(render().find(n => n.props.accessibilityRole === 'progressbar').props.accessibilityValue.now, 23);
});
test('empty and unavailable periods do not display a misleading percentage', () => {
  for (const missing of [false, true]) {
    const cycles = Array.from({ length: 6 }, (_, index) => ({ label: `Period ${index}`, total: missing ? null : 0, unique: missing ? null : 0, notMet: missing ? null : 0 }));
    const nodes = harness(cycles)();
    const progress = nodes.find(n => n.props.accessibilityRole === 'progressbar');
    assert.equal(progress.props.accessibilityValue.now, undefined);
    assert.equal(progress.props.accessibilityValue.text, missing ? 'Unavailable' : 'No assigned clients');
    assert.ok(!nodes.some(n => n.props.children === 'NaN%'));
  }
});
const paceFunctions = {};
new Function('require', 'exports', output)(name => name === 'react-native' ? { StyleSheet: { create: x => x } } : {}, paceFunctions);
test('expected pace includes today and respects past, future, end dates and leap years', () => {
  const pace = paceFunctions.getContactCyclePace;
  const december = pace(5, new Date(2026, 11, 9));
  assert.equal(december.expected, 64);
  assert.equal(december.remaining, 22);
  assert.equal(december.fraction, 39 / 61);
  assert.deepEqual(pace(4, new Date(2026, 11, 9)), { fraction: 1, expected: 100, remaining: 0 });
  assert.deepEqual(pace(5, new Date(2026, 9, 31)), { fraction: 0, expected: 0, remaining: 61 });
  assert.equal(pace(5, new Date(2026, 10, 1)).fraction, 1 / 61);
  assert.equal(pace(5, new Date(2026, 11, 31)).expected, 100);
  assert.equal(pace(0, new Date(2028, 0, 1)).remaining, 59);
});

test('summary buttons open the matching metric and selected cycle, including zero results', () => {
 const calls=[];
 const cycles=Array.from({length:6},(_,index)=>({label:`Period ${index}`,total:0,unique:0,notMet:2}));
 const render=harness(cycles,(...args)=>calls.push(args));
 let nodes=render();
 nodes.filter(n=>n.props.accessibilityRole==='tab')[0].props.onPress();
 nodes=render();
 const buttons=nodes.filter(n=>n.props.accessibilityRole==='button');
 assert.equal(buttons.length,3);
 buttons.forEach(button=>{assert.equal(button.props.disabled,false);button.props.onPress();});
 assert.deepEqual(calls,['total','unique','notMet'].map(metric=>[metric,0,new Date().getFullYear()]));
 const pending=harness(cycles.map(cycle=>({...cycle,total:null,unique:null,notMet:null})),()=>{})();
 assert.ok(pending.filter(n=>n.props.accessibilityRole==='button').every(n=>n.props.disabled));
});
