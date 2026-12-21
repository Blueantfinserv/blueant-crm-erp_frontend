const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const periods = {
  yesterday: { value: 4, error: false },
  today: { value: null, error: false },
  thisWeek: { value: 7, error: false },
  last4Weeks: { value: null, error: true },
};
let queryEnabled = null;
const component = () => loadTs('src/screens/salesTeam/TeamMeetingsCard.tsx', {
  react: { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  'react-native': { Pressable: 'Pressable', StyleSheet: { create: value => value }, Text: 'Text', View: 'View', useWindowDimensions: () => ({ width: 1400 }) },
  'react-native-paper': { Icon: 'Icon' },
  '../../components/LoadingSkeleton': { LoadingSkeleton: 'LoadingSkeleton', SkeletonBlock: 'SkeletonBlock' },
  './meetingPeriods': { teamMeetingPeriods: [
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'today', label: 'Today' }, { id: 'thisWeek', label: 'This Week' }, { id: 'last4Weeks', label: 'Last 4 Weeks' },
  ] },
  './useTeamMeetingCounts': { useTeamMeetingCounts: (_userId, _day, _kind, enabled) => {
    queryEnabled = enabled;
    return { counts: periods, retry: () => {} };
  } },
  './teamTrendSelectors': {},
}).TeamMeetingsCard;

function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}

test('only the meetings card adds Yesterday before Today and opens its period', () => {
  let opened;
  const all = nodes(component()({ userId: 81, day: '2026-12-16', onOpen: period => { opened = period; } }));
  const buttons = all.filter(node => node.props?.accessibilityRole === 'button');
  assert.equal(buttons.length, 4);
  assert.match(buttons[0].props.accessibilityLabel, /^Yesterday/);
  buttons[0].props.onPress();
  assert.equal(opened, 'yesterday');
  const clients = nodes(component()({ userId: 81, day: '2026-12-16', kind: 'clients', onOpen() {} }));
  assert.equal(clients.filter(node => node.props?.accessibilityRole === 'button').length, 3);
});

test('meeting metric cards show skeleton only for pending values and preserve loaded/error values', () => {
  const tree = component()({ userId: 81, day: '2026-12-16', onOpen: () => {} });
  const all = nodes(tree);
  assert.equal(all.filter(node => node.type === 'LoadingSkeleton').length, 1);
  const values = all.filter(node => node.type === 'Text').map(node => node.props.children);
  assert.ok(values.includes('7'));
  assert.ok(values.includes('Retry'));
});

test('meeting card uses supplied weekly counts and skips the independent count query', () => {
  queryEnabled = null;
  const tree = component()({
    userId: 81,
    day: '2026-12-17',
    onOpen: () => {},
    meetingCounts: {
      today: { value: 2, error: false },
      thisWeek: { value: 93, error: false },
      last4Weeks: { value: 651, error: false },
    },
  });
  const values = nodes(tree).filter(node => node.type === 'Text').map(node => node.props.children);

  assert.equal(queryEnabled, false);
  assert.ok(values.includes('93'));
  assert.ok(values.includes('651'));
  assert.ok(!values.includes('7'));
});
