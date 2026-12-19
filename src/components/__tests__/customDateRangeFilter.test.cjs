const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../../screens/salesTeam/__tests__/loadTs.cjs');

function harness(value = null) {
  const states = [], changes = [];
  let cursor = 0;
  const element = (type, props) => ({ type, props });
  const { CustomDateRangeFilter } = loadTs('src/components/CustomDateRangeFilter.tsx', {
    react: { useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; } },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    'react-native': { View: 'View', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', StyleSheet: { create: x => x } },
    'react-native-paper': { Icon: 'Icon' },
    'src/screens/salesCoordinator/components/CoordinatorCalendars.tsx': { InlineCalendar: 'InlineCalendar' },
  });
  const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.props?.children)] : [];
  const text = node => Array.isArray(node) ? node.map(text).join('') : typeof node === 'string' ? node : node && typeof node === 'object' ? text(node.props?.children) : '';
  const render = () => { cursor = 0; return nodes(CustomDateRangeFilter({ value, onChange: next => changes.push(next) })); };
  return { changes, render, button: label => render().find(node => node.type === 'Pressable' && text(node) === label), calendar: () => render().find(node => node.type === 'InlineCalendar'), open: () => render().find(node => node.props?.accessibilityLabel?.startsWith('Choose custom') || node.props?.accessibilityLabel?.startsWith('Custom Date Range:')).props.onPress() };
}

test('reused range picker requires both ordered dates and applies only after confirmation', () => {
  const h = harness(); h.open();
  assert.equal(h.button('Apply').props.disabled, true);
  h.calendar().props.onSelect('2026-12-10');
  h.calendar().props.onSelect('2026-12-05');
  assert.equal(h.button('Apply').props.disabled, true);
  assert.deepEqual(h.changes, []);
  h.calendar().props.onSelect('2026-12-20');
  assert.equal(h.button('Apply').props.disabled, false);
  h.button('Apply').props.onPress();
  assert.deepEqual(h.changes, [{ from: '2026-12-10', to: '2026-12-20' }]);
  assert.equal(h.render().find(node => node.type === 'Modal').props.visible, false);
});

test('cancel leaves the applied range unchanged; Clear restores the original card scope', () => {
  const value = { from: '2026-11-01', to: '2026-11-30' };
  const h = harness(value); h.open();
  h.calendar().props.onSelect('2026-10-01');
  h.button('Cancel').props.onPress();
  assert.deepEqual(h.changes, []);
  h.open();
  assert.equal(h.calendar().props.value, value.from);
  h.button('Clear').props.onPress();
  assert.deepEqual(h.changes, [null]);
});
