const { withUiModules } = require('../../../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../ClientContactCycleChart.tsx'), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const animationEffects = [], animationConfigs = [];
class FakeAnimatedValue { setValue() {} interpolate(config) { return config; } }
function harness(cycles, onSelectMetric, options = {}, viewportWidth = 1440, platform = 'ios') {
  let selected;
  const exports = {};
  const element = (type, props) => ({ type, props });
  const deps = {
    react: { useId: () => 'test-coverage', useRef: initial => ({ current: initial }), useEffect: effect => animationEffects.push(effect), useState(initial) { selected ??= initial; return [selected, value => { selected = value; }]; } },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    'react-native': {
      Platform: { OS: platform },
      useWindowDimensions: () => ({ width: viewportWidth }), View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', StyleSheet: { create: x => x },
      Animated: { Value: FakeAnimatedValue, View: 'AnimatedView', timing: (_value, config) => { animationConfigs.push(config); return { start() {}, stop() {} }; } },
      Easing: { out: easing => easing, cubic: 'cubic' },
    },
    'react-native-paper': { Icon: 'Icon' },
    'react-native-svg': { __esModule: true, default: 'Svg', Path: 'Path', Circle: 'Circle', Line: 'Line', Rect: 'Rect', Defs: 'Defs', RadialGradient: 'RadialGradient', LinearGradient: 'SvgGradient', Stop: 'Stop', Text: 'SvgText', TSpan: 'TSpan' },
  };
  new Function('require', 'exports', output)(withUiModules(name => { assert.ok(deps[name], name); return deps[name]; }), exports);
  const render = () => {
    const nodes = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      nodes.push(node); visit(node.props?.children);
    }
    visit(exports.ClientContactCycleChart({ cycles, height: 100, onSelectMetric, ...options }));
    return nodes;
  };
  return render;
}

test('decorative SVGs use aria-hidden on web without leaking native accessible props', () => {
 const cycles=Array.from({length:6},()=>({label:'Period',total:0,unique:0,notMet:0}));
 for(const platform of ['web','ios']) {
  const svgs=harness(cycles,undefined,{},1440,platform)().filter(node=>node.type==='Svg');
  assert.ok(svgs.length>=2);
  for(const svg of svgs) {
   assert.equal(svg.props.accessible,platform==='web'?undefined:false);
   assert.equal(svg.props['aria-hidden'],platform==='web'?true:undefined);
  }
 }
});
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
new Function('require', 'exports', output)(withUiModules(name => name === 'react-native' ? { StyleSheet: { create: x => x } } : {}), paceFunctions);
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

test('RM places one month selector between mode-specific gauges with separate gradients',()=>{
 const cycles=Array.from({length:6},(_,index)=>({label:`Period ${index}`,total:30,unique:25,notMet:116,physicalUnique:10,phoneUnique:20}));
 cycles[0]={label:'Jan-Feb',total:10,unique:5,notMet:20,physicalUnique:4,phoneUnique:2};
 const render=harness(cycles,()=>{},{showSecondCoverageGraph:true});
 const nodes=render();
 const gauges=nodes.filter(node=>node.props.accessibilityRole==='progressbar');
 assert.equal(gauges.length,2);
 assert.equal(gauges[0].props.accessibilityValue.now,10);
 assert.equal(gauges[1].props.accessibilityValue.now,20);
 assert.equal(gauges[0].props.accessibilityLabel,'Unique physical meetings');
 assert.equal(gauges[1].props.accessibilityLabel,'Unique phone calls');
 assert.equal(nodes.filter(node=>node.type==='ScrollView').length,1);
 nodes.find(node=>node.props.accessibilityRole==='tab').props.onPress();
 assert.deepEqual(render().filter(node=>node.props.accessibilityRole==='progressbar').map(node=>node.props.accessibilityValue.now),[4,2]);
 assert.equal(new Set(nodes.filter(node=>node.type==='RadialGradient').map(node=>node.props.id)).size,6);
 const other=harness(cycles,()=>{})();
 assert.equal(other.filter(node=>node.props.accessibilityRole==='progressbar').length,1);
 assert.equal(other.filter(node=>node.type==='ScrollView').length,1);
});
test('contact coverage gauges animate in together after their data loads', () => {
  animationEffects.length = 0;
  animationConfigs.length = 0;
  const cycles = Array.from({ length: 6 }, (_, index) => ({ label: `Period ${index}`, total: 30, unique: 25, notMet: 116, physicalUnique: 10, phoneUnique: 20 }));
  const nodes = harness(cycles, () => {}, { showSecondCoverageGraph: true })();
  assert.equal(nodes.filter(node => node.type === 'AnimatedView').length, 2);
  animationEffects.forEach(effect => effect());
  assert.equal(animationConfigs.length, 1);
  assert.equal(animationConfigs[0].duration, 650);
  assert.equal(animationConfigs[0].useNativeDriver, true);
});

test('selected contact period requests its cycle data', () => {
  animationEffects.length = 0;
  const calls = [];
  const current = Math.floor(new Date().getMonth() / 2);
  const cycles = Array.from({ length: 6 }, (_, index) => ({ label: `Period ${index}`, total: null, unique: null, notMet: null }));
  harness(cycles, undefined, { onSelectPeriod: period => calls.push(period) })();
  animationEffects[0]();
  assert.deepEqual(calls, [current]);
});

test('phone layout reserves its height and places the vertical picker between smaller gauges',()=>{
 const cycles=Array.from({length:6},(_,index)=>({label:`Period ${index}`,total:30,unique:25,notMet:116,physicalUnique:10,phoneUnique:20}));
 const render=harness(cycles,()=>{},{showSecondCoverageGraph:true},360);
 const nodes=render();
 assert.equal(nodes.filter(node=>node.props.accessibilityRole==='progressbar').length,2);
 assert.ok(!nodes.some(node=>node.props.children==='PERIOD'));
 const rootStyle=Object.assign({},...nodes[0].props.style.filter(Boolean));
 assert.equal(rootStyle.flexBasis,'auto');
 assert.equal(rootStyle.flexShrink,0);
 const coverage=nodes.find(node=>Array.isArray(node.props.style)&&node.props.style.some(style=>style?.height===124));
 assert.ok(coverage,'Mobile chart must reserve its full height in the document flow');
 const picker=nodes.find(node=>node.type==='ScrollView');
 assert.equal(picker.props.horizontal,false);
 assert.ok(nodes.some(node=>node.props.accessibilityLabel==='Previous period'));
 nodes.find(node=>node.props.accessibilityRole==='tab').props.onPress();
 assert.ok(render().find(node=>node.props.accessibilityRole==='tab').props.accessibilityState.selected);
});
