const { withUiModules } = require('../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function renderWorkspace(width, role, coordinates = true) {
  const exports = {}, opened = [];
  let closed = false;
  const state = [];
  let cursor = 0;
  const imports = name => {
    if (name === 'react') return { useState: initial => { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }]; } };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', StyleSheet: { create: styles => styles }, useWindowDimensions: () => ({ width, height: 900 }), Linking: { openURL: url => opened.push(url) } };
    if (name === 'react-native-paper') return { Icon: 'Icon' };
    return { employeeRoleLabels: () => role === 'SC' ? { person: 'Sales Coordinator', id: 'Sales Coordinator ID' } : { person: 'Relationship Manager', id: 'RM ID' }, maskedMobile: value => value ? '98******40' : '—', mapUrlFor: () => coordinates ? 'https://maps.google.com/?q=1,2' : null, show: value => value == null || value === '' ? '—' : String(value) };
  };
  new Function('require', 'exports', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/components/ClientVerificationWorkspace.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText)(withUiModules(imports), exports);
  const render = () => { cursor = 0; return exports.ClientVerificationWorkspace({ meeting: { clientName: 'Client', employeeName: 'Assigned employee', employeeCode: 'E1', meetingMode: 'PHYSICAL', meetingCode: 'CLM1', mobileNumber: '9876543240' }, fields: 'FORM', categories: 'CATEGORIES', amounts: 'AMOUNTS', footer: 'SUBMIT', onClose: () => { closed = true; } }); };
  const tree = render();
  function nodes(node) { if (!node || typeof node !== 'object') return []; if (Array.isArray(node)) return node.flatMap(nodes); return [node, ...nodes(node.props?.children)]; }
  function text(node) { if (node == null || typeof node === 'boolean') return ''; if (typeof node !== 'object') return String(node); return Array.isArray(node) ? node.map(text).join('') : text(node.props?.children); }
  return { tree, nodes: nodes(tree), text: text(tree), opened, closed: () => closed, rerender: () => nodes(render()) };
}

test('desktop client workspace shows role-specific identity and preserves close/map actions', () => {
  for (const role of ['RM', 'SC']) {
    const h = renderWorkspace(1440, role);
    assert.ok(h.text.includes(role === 'SC' ? 'Sales Coordinator' : 'Relationship Manager'));
    assert.ok(!h.text.includes('RM ID'));
    assert.ok(!h.text.includes('Sales Coordinator ID'));
    assert.ok(h.text.includes('Joined With'));
    assert.ok(!h.text.includes('Mobile Number'));
    assert.ok(!h.text.includes('Alternate Mobile'));
    assert.ok(h.text.includes('Email'));
    assert.ok(h.text.includes('Client Location'));
    assert.ok(h.text.includes('Client Details'));
    assert.ok(!h.text.includes('Meeting ID'));
    assert.ok(!h.text.includes('Lead Status'));
    assert.ok(h.text.includes('CLIENT MEETING VERIFICATION'));
    assert.ok(!h.text.includes('PENDING VERIFICATION'));
    assert.ok(h.text.includes('Physical'));
    assert.ok(h.text.includes('FORM') && h.text.includes('CATEGORIES') && h.text.includes('AMOUNTS') && h.text.includes('SUBMIT'));
    h.nodes.find(node => node.props?.accessibilityLabel === 'Close meeting verification').props.onPress();
    assert.equal(h.closed(), true);
    h.nodes.find(node => node.props?.accessibilityRole === 'link').props.onPress();
    assert.equal(h.opened.length, 1);
    assert.ok(!h.text.includes('Open in Google Maps'));
    assert.ok(!h.text.includes('Location unavailable'));
  }
});

test('mobile stacks content and disables Maps when coordinates are unavailable', () => {
  const h = renderWorkspace(390, 'SC', false);
  assert.ok(h.nodes.some(node => Array.isArray(node.props?.style) && node.props.style.some(style => style?.flexDirection === 'column')));
  const map = h.nodes.find(node => node.props?.accessibilityRole === 'link');
  assert.equal(map.props.disabled, true);
  map.props.onPress();
  assert.equal(h.opened.length, 0);
});


test('business sidebar follows the measured left-column height on desktop', () => {
  const h = renderWorkspace(1440, 'RM');
  h.nodes.find(node => node.props?.onLayout).props.onLayout({ nativeEvent: { layout: { height: 512.2 } } });
  const updated = h.rerender();
  assert.ok(updated.some(node => Array.isArray(node.props?.style) && node.props.style.some(style => style?.height === 513)));
});


test('header matches the content width excluding the outer scrollbar', () => {
  const h = renderWorkspace(1440, 'RM');
  h.nodes.find(node => node.type === 'ScrollView').props.onContentSizeChange(1365, 800);
  assert.ok(h.rerender().some(node => Array.isArray(node.props?.style) && node.props.style.some(style => style?.width === 1325 && style?.marginRight === 0)));
});
