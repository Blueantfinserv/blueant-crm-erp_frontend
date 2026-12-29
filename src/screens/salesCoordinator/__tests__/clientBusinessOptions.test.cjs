const { withUiModules } = require('../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function harness(loadOptions, answer = 'YES', workspace = false) {
  const slots = [];
  let cursor = 0, effects = [], calls = 0;
  let form = { businessGenerated: answer, businessItems: [], meetingTime: '', aloneWith: 'SELF', remarks: '' };
  const react = {
    createElement: () => null,
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useEffect(callback, deps) { const i = cursor++; if (!slots[i] || deps.some((value, index) => value !== slots[i].deps[index])) { slots[i]?.cleanup?.(); effects.push(() => { slots[i] = { deps, cleanup: callback() }; }); } },
  };
  const constants = {};
  new Function('require', 'exports', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/coordinatorConstants.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(withUiModules(() => ({})), constants);
  const styles = new Proxy({}, { get: () => ({}) });
  const imports = name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { Platform: { OS: 'web' }, View: 'View', ScrollView: 'ScrollView', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', useWindowDimensions: () => ({ width: 1200 }) };
    if (name === '@react-native-picker/picker') return { Picker: Object.assign(() => null, { Item: 'PickerItem' }) };
    if (name.endsWith('/clientMeeting')) return { clientMeetingApi: { getBusinessOptions: () => { calls++; return loadOptions(); } } };
    if (name.endsWith('/coordinatorConstants')) return constants;
    if (name.endsWith('/coordinatorUtils')) return { isNotConductedMeeting: () => false, isValidAmount: value => value.trim() && Number.isFinite(Number(value)) && Number(value) >= 0, localToday: () => '2026-11-25' };
    if (name.endsWith('/ThemeProvider')) return { useAppTheme: () => ({ isDark: false }) };
    if (name.endsWith('/salesCoordinatorStyles')) return { styles, popupStyles: styles, verificationStyles: styles };
    return new Proxy({}, { get: (_, key) => String(key) });
  };
  const exported = {};
  new Function('require', 'exports', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/components/VerificationForms.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText)(withUiModules(imports), exported);
  function render() { cursor = 0; effects = []; const tree = exported.ClientVerificationFields({ meeting: {}, form, setForm: update => { form = update(form); }, submitError: null, submitting: false, onSubmit() {}, ...(workspace ? { onClose() {} } : {}) }); effects.forEach(effect => effect()); return tree; }
  function nodes(tree) { if (!tree || typeof tree !== 'object') return []; if (Array.isArray(tree)) return tree.flatMap(nodes); return [tree, ...nodes(tree.props?.children)]; }
  function text(tree) { if (tree == null || typeof tree === 'boolean') return ''; if (typeof tree !== 'object') return String(tree); return Array.isArray(tree) ? tree.map(text).join('') : text(tree.props?.children); }
  return { render, nodes, text, form: () => form, calls: () => calls, answer(value) { form.businessGenerated = value; } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('renders all backend options and requires amounts only for the configured categories', async () => {
  const options = ['Bank Change / Update', 'SIP STP Start', 'Redeem', ...Array.from({ length: 20 }, (_, i) => `Backend category ${i}`)];
  const h = harness(async () => options);
  h.render(); await flush();
  let tree = h.render();
  const buttons = h.nodes(tree).filter(node => node.type === 'Pressable' && options.includes(h.text(node)));
  assert.equal(buttons.length, 23);
  buttons[2].props.onPress();
  assert.deepEqual(h.form().businessItems, [{ businessType: options[2], amount: '' }]);
  tree = h.render();
  assert.ok(!h.text(tree).includes('Amount *'));
  const input = h.nodes(tree).find(node => node.type === 'TextInput' && node.props.placeholder === 'Enter amount');
  input.props.onChangeText('0');
  assert.equal(h.form().businessItems[0].amount, '0');
  h.answer('NO'); h.render(); h.answer('YES'); h.render(); await flush();
  assert.equal(h.calls(), 1);
});

test('does not load options for NO and recovers failed loading through retry', async () => {
  let fail = true;
  const h = harness(async () => { if (fail) throw new Error('Options unavailable'); return ['Redeem']; }, 'NO');
  h.render(); await flush(); assert.equal(h.calls(), 0);
  h.answer('YES'); h.render(); await flush();
  let tree = h.render();
  assert.ok(h.text(tree).includes('Options unavailable'));
  const retry = h.nodes(tree).find(node => node.type === 'Pressable' && h.text(node) === 'Retry business options');
  fail = false; retry.props.onPress(); h.render(); await flush(); tree = h.render();
  assert.ok(h.text(tree).includes('Redeem'));
  assert.ok(!h.text(tree).includes('Options unavailable'));
  assert.equal(h.calls(), 2);
});


test('category search filters without losing selections or refetching options', async () => {
  const h = harness(async () => ['Redeem', 'Bank Change / Update', 'SIP STP Start']);
  h.render(); await flush();
  let tree = h.render();
  h.nodes(tree).find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Redeem').props.onPress();
  tree = h.render();
  assert.equal(h.nodes(tree).find(node => node.props?.accessibilityLabel === 'Redeem').props.accessibilityState.checked, true);
  h.nodes(tree).find(node => node.props?.accessibilityLabel === 'Search business categories').props.onChangeText('bank');
  tree = h.render();
  assert.deepEqual(h.nodes(tree).filter(node => node.props?.accessibilityRole === 'checkbox').map(node => node.props.accessibilityLabel), ['Bank Change / Update']);
  assert.equal(h.form().businessItems[0].businessType, 'Redeem');
  assert.ok(h.text(tree).includes('1 selected'));
  h.nodes(tree).find(node => node.props?.accessibilityLabel === 'Search business categories').props.onClear();
  tree = h.render();
  assert.equal(h.nodes(tree).filter(node => node.props?.accessibilityRole === 'checkbox').length, 3);
  assert.equal(h.calls(), 1);
});


test('workspace places categories, optional amounts and submit in separate regions', async () => {
  const h = harness(async () => ['Redeem', 'KYC'], 'YES', true);
  h.render(); await flush();
  let tree = h.render();
  let workspace = h.nodes(tree).find(node => node.type === 'ClientVerificationWorkspace');
  assert.ok(workspace);
  assert.equal(workspace.props.amounts, null);
  const option = h.nodes(workspace.props.categories).find(node => node.props?.accessibilityLabel === 'Redeem');
  option.props.onPress(); tree = h.render();
  workspace = h.nodes(tree).find(node => node.type === 'ClientVerificationWorkspace');
  assert.ok(h.text(workspace.props.amounts).includes('Business Amounts'));
  assert.ok(h.text(workspace.props.amounts).includes('Redeem'));
  assert.ok(!h.text(workspace.props.categories).includes('Amount (optional)'));
  assert.ok(h.nodes(workspace.props.footer).some(node => node.props?.label === 'Verify'));
});


test('desktop workspace list fills available sidebar space without the old height cap', async () => {
  const h = harness(async () => ['Redeem', 'KYC'], 'YES', true);
  h.render(); await flush();
  const workspace = h.nodes(h.render()).find(node => node.type === 'ClientVerificationWorkspace');
  const list = h.nodes(workspace.props.categories).find(node => node.type === 'ScrollView');
  assert.equal(list.props.style.flexGrow, 1);
  assert.equal(list.props.style.flexBasis, 0);
  assert.equal(list.props.style.maxHeight, undefined);
});


test('Clear resets selected business categories and their amounts', async () => {
  const h = harness(async () => ['Redeem', 'KYC']);
  h.render(); await flush();
  let tree = h.render();
  h.nodes(tree).find(node => node.props?.accessibilityLabel === 'Redeem').props.onPress();
  tree = h.render();
  h.nodes(tree).find(node => node.type === 'TextInput' && node.props.placeholder === 'Enter amount').props.onChangeText('1500');
  tree = h.render();
  const clear = h.nodes(tree).find(node => node.props?.accessibilityLabel === 'Clear selected business categories');
  assert.equal(clear.props.disabled, false);
  clear.props.onPress();
  tree = h.render();
  assert.deepEqual(h.form().businessItems, []);
  assert.ok(h.text(tree).includes('0 selected'));
  assert.equal(h.nodes(tree).find(node => node.props?.accessibilityLabel === 'Clear selected business categories').props.disabled, true);
  assert.ok(!h.text(tree).includes('Select applicable categories'));
  assert.ok(!h.text(tree).includes('Selected Categories ('));
});

test('only the eleven requested categories open amount inputs', async () => {
  const required = ['Change of Broker', 'Lumpsum Switch / Change', 'Other Transaction', 'Redeem', 'SIP STP Start', 'SIP STP Stop', 'Switch', 'SWP Start', 'SWP Stop', 'Transmission', 'Joint Holding (AOS)'];
  const other = ['Bank Change / Update', 'CAN Create', 'Change of Tax Status', 'KYC', 'Mail ID Update', 'Minor to Major', 'Mobile Number Update', 'Name Change', 'Nominee Change / Update', 'Payzee Update', 'Reporting', 'Folio Club'];
  const h = harness(async () => [...required, ...other], 'YES', true);
  h.render(); await flush();
  let workspace = h.nodes(h.render()).find(node => node.type === 'ClientVerificationWorkspace');
  for (const name of other) h.nodes(workspace.props.categories).find(node => node.props?.accessibilityLabel === name).props.onPress();
  workspace = h.nodes(h.render()).find(node => node.type === 'ClientVerificationWorkspace');
  assert.equal(workspace.props.amounts, null);
  for (const name of required) h.nodes(workspace.props.categories).find(node => node.props?.accessibilityLabel === name).props.onPress();
  workspace = h.nodes(h.render()).find(node => node.type === 'ClientVerificationWorkspace');
  assert.equal(h.nodes(workspace.props.amounts).filter(node => node.type === 'TextInput').length, 11);
  assert.ok(!h.text(workspace.props.amounts).includes('optional'));
  assert.equal(h.form().businessItems.length, 23);
});


test('custom client dropdowns retain hour formatting, companion cleanup and business reset', () => {
  const h = harness(async () => ['Redeem'], 'YES', true);
  const fields = () => h.nodes(h.nodes(h.render()).find(node => node.type === 'ClientVerificationWorkspace').props.fields);
  const dropdown = label => fields().find(node => node.type === 'VerificationDropdown' && node.props.label === label);
  assert.ok(dropdown('Meeting Time'));
  assert.ok(dropdown('Along With'));
  assert.ok(dropdown('Business/Service Request'));
  assert.ok(dropdown('BlueAnt App Used'));
  dropdown('Meeting Time').props.onChange('14');
  assert.equal(h.form().meetingTime, '14:00:00');
  h.form().personName = 'Someone'; h.form().position = 'SM';
  dropdown('Along With').props.onChange('SELF');
  assert.equal(h.form().personName, ''); assert.equal(h.form().position, '');
  h.form().businessItems = [{ businessType: 'Redeem', amount: '100' }];
  dropdown('Business/Service Request').props.onChange('NO');
  assert.deepEqual(h.form().businessItems, []);
  h.form().blueantAppLocked = true;
  assert.equal(dropdown('BlueAnt App Used').props.disabled, true);
});
