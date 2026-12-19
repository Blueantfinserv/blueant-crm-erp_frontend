const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTs } = require('../../../screens/salesTeam/__tests__/loadTs.cjs');
const element = (type, props) => ({ type, props });
const mocks = {
  react: { forwardRef: render => render },
  'react/jsx-runtime': { jsx: element, jsxs: element },
  'react-native': { Pressable: 'Pressable', TextInput: 'TextInput', View: 'View', Text: 'Text', ActivityIndicator: 'Spinner' },
};
const { Button } = loadTs('src/components/ui/Button.tsx', mocks);
const { Input } = loadTs('src/components/ui/Input.tsx', mocks);
const { Surface } = loadTs('src/components/ui/Surface.tsx', mocks);
const { Badge } = loadTs('src/components/ui/Badge.tsx', mocks);
const { DropdownOption } = loadTs('src/components/ui/DropdownControls.tsx', mocks);

test('migrated buttons preserve native layout, child tree, refs, accessibility and event identity', async () => {
  let calls = 0;
  const onPress = async event => { calls++; return event; };
  const style = state => [{ width: 137, height: 36 }, state.pressed && { opacity: 0.7 }];
  const children = { type: 'Text', props: { children: 'Save' } };
  const ref = { current: null }, accessibilityState = { selected: true };
  const node = Button({ preserveLayout: true, style, children, onPress, accessibilityState, nativeID: 'existing-action' }, ref);
  assert.equal(node.type, 'Pressable');
  assert.equal(node.props.children, children);
  assert.equal(node.props.style, style);
  assert.equal(node.props.ref, ref);
  assert.equal(node.props.onPress, onPress);
  assert.equal(node.props.accessibilityState, accessibilityState);
  assert.equal(node.props.disabled, undefined);
  assert.equal(node.props.nativeID, 'existing-action');
  assert.equal(await node.props.onPress('event'), 'event');
  assert.equal(calls, 1);
});

test('default buttons provide semantic tones and loading locks without moving caller logic', () => {
  const node = Button({ label: 'Hold', variant: 'hold', size: 'small', loading: true }, null);
  assert.equal(node.props.disabled, true);
  assert.equal(node.props.accessibilityState.busy, true);
  const base = node.props.style({ pressed: false })[0];
  assert.equal(base.minHeight, 34);
  assert.equal(base.backgroundColor, '#FFFBEB');
});

test('input migration preserves value, cursor, focus ref, validation and keyboard props exactly', () => {
  const ref = { current: null }, selection = { start: 2, end: 2 }, style = [{ height: 30, width: '48%' }];
  const onChangeText = () => {};
  const node = Input({ preserveLayout: true, value: '123', selection, style, onChangeText, secureTextEntry: true, keyboardType: 'numeric' }, ref);
  assert.equal(node.type, 'TextInput');
  assert.equal(node.props.style, style);
  assert.equal(node.props.selection, selection);
  assert.equal(node.props.onChangeText, onChangeText);
  assert.equal(node.props.ref, ref);
  assert.equal(node.props.secureTextEntry, true);
  assert.equal(node.props.value, '123');
});

test('surface and badge compatibility mode add no containers or dimensions', () => {
  const style = { width: '31%', minHeight: 82 }, children = ['unchanged'];
  for (const component of [Surface, Badge]) {
    const node = component({ preserveLayout: true, style, children, onLayout: () => {}, nativeID: 'existing-panel' });
    assert.equal(node.type, 'View');
    assert.equal(node.props.style, style);
    assert.equal(node.props.children, children);
    assert.equal(node.props.nativeID, 'existing-panel');
  }
});

test('dropdown option preserves existing selection/disabled state and handlers', () => {
  const onPress = () => {}, style = { height: 38 };
  const node = DropdownOption({ preserveLayout: true, style, onPress, disabled: true, accessibilityState: { selected: true } }, null);
  assert.equal(node.props.accessibilityState.selected, true);
  assert.equal(node.props.disabled, true);
  assert.equal(node.props.style, style);
  assert.equal(node.props.onPress, onPress);
});

test('shared UI has no dependencies on API, auth, services or feature business modules', () => {
  for (const file of fs.readdirSync('src/components/ui').filter(file => file.endsWith('.tsx'))) {
    const source = fs.readFileSync(path.join('src/components/ui', file), 'utf8');
    assert.doesNotMatch(source, /from ['"][^'"]*(?:\/api\/|\/services\/|\/context\/|\/modules\/)/, file);
  }
});
