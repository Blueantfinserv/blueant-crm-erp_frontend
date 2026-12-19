const { withUiModules } = require('../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const path = require('node:path');
const compile = file => ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const business = {};
new Function('exports', compile('businessGenerated.ts'))(business);
let state = [], cursor = 0;
const element = (type, props) => ({ type, props });
const deps = {
  '@react-native-picker/picker': { Picker: Object.assign(function Picker() {}, { Item: 'PickerItem' }) },
  'react-native-paper': { Icon: 'Icon' },
  react: { useMemo: fn => fn(), useState: initial => { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], v => state[i] = v]; } },
  'react/jsx-runtime': { jsx: element, jsxs: element },
  'react-native': { FlatList: 'FlatList', Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: x => x } },
  '../salesCoordinator/components/CoordinatorCalendars': { DatePickerField: 'DatePickerField' },
  './businessGenerated': business,
};
const api = {};
new Function('exports', 'require', compile('BusinessGeneratedListScreen.tsx'))(api, withUiModules(name => { assert.ok(deps[name], name); return deps[name]; }));
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.props?.children)] : [];
test('custom dates filter the loaded entries inclusively, and Back exits the page', () => {
  const rows = ['2026-12-01', '2026-12-02', '2026-12-03'].map((date, i) => ({ id: String(i), client: 'Client', date, category: 'sip', amount: 100, meetingCode: String(i) }));
  let back = false;
  const render = () => { cursor = 0; return nodes(api.BusinessGeneratedListScreen({ period: 'YTD', entries: rows, onBack: () => back = true })); };
  let tree = render();
  tree.find(n => n.type === 'Pressable' && nodes(n).some(child => child.props?.children === 'Custom Date Range')).props.onPress();
  tree = render();
  tree.find(n => n.type === 'DatePickerField' && n.props.label === 'From date').props.onSelect('2026-12-02');
  tree = render();
  tree.find(n => n.type === 'DatePickerField' && n.props.label === 'To date').props.onSelect('2026-12-03');
  tree = render();
  assert.deepEqual(tree.find(n => n.type === 'FlatList').props.data.map(r => r.date), ['2026-12-03', '2026-12-02']);
  tree.find(n => n.type === 'Pressable').props.onPress();
  assert.equal(back, true);
  tree.find(n => n.type === 'DatePickerField' && n.props.label === 'From date').props.onSelect('2026-12-04');
  tree = render();
  assert.ok(tree.some(n => n.props?.accessibilityRole === 'alert'));
  assert.equal(tree.find(n => n.type === 'FlatList').props.data.length, 0);
});
test('same client meeting shares one card while different meetings remain separate', () => {
  state = ['2026-12-01', '2026-12-31']; cursor = 0;
  const entries = [
    { id: '1', clientCode: 'C1', client: 'Client', date: '2026-12-02', meetingCode: 'M1', category: 'sip', amount: 2500 },
    { id: '2', clientCode: 'C1', client: 'Client', date: '2026-12-02', meetingCode: 'M1', category: 'sipStop', amount: -2500 },
    { id: '3', clientCode: 'C1', client: 'Client', date: '2026-12-03', meetingCode: 'M2', category: 'lumpsum', amount: 1000 },
  ];
  const tree = nodes(api.BusinessGeneratedListScreen({ period: 'YTD', entries, onBack() {} }));
  const list = tree.find(n => n.type === 'FlatList');
  assert.equal(list.props.data.length, 2);
  const group = list.props.data.find(g => g.meetingCode === 'M1');
  assert.equal(group.entries.length, 2);
  assert.equal(business.summarizeNetBusiness(group.entries).amount, 0);
  const card = nodes(list.props.renderItem({ item: group }));
  assert.equal(card.filter(n => n.type === 'Text' && n.props.children === 'Client').length, 1);
});
test('business filter separates SIP and lumpsum with their corresponding deductions', () => {
  state = ['2026-11-28', '2026-12-14'];
  const categories = ['sip', 'sipStop', 'lumpsum', 'broker', 'redeem'];
  const entries = categories.map((category, i) => ({ id: String(i), clientCode: 'C1', client: 'Client', date: '2026-12-02', meetingCode: 'M1', category, amount: [100, -20, 1000, 500, -200][i] }));
  const render = () => { cursor = 0; return nodes(api.BusinessGeneratedListScreen({ period: 'YTD', entries, onBack() {} })); };
  let tree = render();
  tree.find(n => n.props?.accessibilityLabel === 'Business type').props.onValueChange('sip');
  tree = render();
  let rows = tree.find(n => n.type === 'FlatList').props.data.flatMap(g => g.entries);
  assert.deepEqual(rows.map(r => r.category), ['sip', 'sipStop']);
  assert.equal(business.summarizeNetBusiness(rows).amount, 80);
  tree.find(n => n.props?.accessibilityLabel === 'Business type').props.onValueChange('lumpsum');
  tree = render();
  rows = tree.find(n => n.type === 'FlatList').props.data.flatMap(g => g.entries);
  assert.deepEqual(rows.map(r => r.category), ['lumpsum', 'broker', 'redeem']);
  assert.equal(business.summarizeNetBusiness(rows).amount, 1300);
});
