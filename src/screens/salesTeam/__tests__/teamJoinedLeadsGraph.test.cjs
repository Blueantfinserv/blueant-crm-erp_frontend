const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const animationEffects = [], animationConfigs = [];
class FakeAnimatedValue {
  constructor(initial) { this.initial = initial; }
  setValue() {}
  interpolate(config) { return { initial: this.initial, ...config }; }
}
const { TeamJoinedLeadsGraph } = loadTs('src/screens/salesTeam/TeamJoinedLeadsGraph.tsx', {
  react: {
    useEffect: effect => animationEffects.push(effect),
    useRef: initial => ({ current: initial }),
  },
  'react/jsx-runtime': {
    Fragment: 'Fragment',
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
  },
  'react-native': {
    Animated: {
      Value: FakeAnimatedValue,
      View: 'AnimatedView',
      timing: (_value, config) => {
        animationConfigs.push(config);
        return { start() {}, stop() {} };
      },
    },
    Easing: { out: easing => easing, cubic: 'cubic' },
    Pressable: 'Pressable',
    StyleSheet: { create: value => value },
    Text: 'Text',
    View: 'View',
  },
  'react-native-paper': { Icon: 'Icon' },
  '../../components/LoadingSkeleton': { LoadingSkeleton: 'LoadingSkeleton', SkeletonBlock: 'SkeletonBlock' },
});

function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (typeof tree.type === 'function') return nodes(tree.type(tree.props));
  return [tree, ...nodes(tree.props?.children)];
}

function textContent(value) {
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return '';
}

test('manager rows are colorful, show joined/active percentages, and open the selected lead list', () => {
  const members = [
    { employeeId: 10, employeeName: 'SM A', activeLeadCount: 20, joinedLeadCount: 5 },
    { employeeId: 20, employeeName: 'SM B', activeLeadCount: 10, joinedLeadCount: 4 },
  ];
  let selected;
  const tree = TeamJoinedLeadsGraph({
    data: members,
    loading: false,
    error: null,
    onSelectMember: member => { selected = member; },
  });
  const all = nodes(tree);
  const rows = all.filter(node => node.type === 'Pressable');
  const text = all.filter(node => node.type === 'Text').map(node => textContent(node.props.children));

  assert.equal(rows.length, 2);
  assert.ok(rows.every(row => row.props.accessibilityRole === 'button'));
  assert.ok(rows[0].props.style({ pressed: false }).some(style => style?.backgroundColor === '#EFF6FF'));
  assert.ok(text.every(label => !/Unique leads|Joined \/ Active|active leads/i.test(label)));
  assert.ok(text.includes('25%'));
  assert.ok(text.includes('40%'));
  rows[1].props.onPress();
  assert.equal(selected, members[1]);
});

test('mobile graph content sizes to its rows without flex overflow', () => {
  const tree = TeamJoinedLeadsGraph({
    data: [{ employeeId: 10, employeeName: 'SM A', activeLeadCount: 20, joinedLeadCount: 5 }],
    loading: false,
    error: null,
    mobile: true,
  });
  const all = nodes(tree);
  assert.ok(tree.props.style.some(style => style?.flex === 0));
  const rows = all.find(node => node.type === 'View' && Array.isArray(node.props.style)
    && node.props.style.some(style => style?.justifyContent === 'flex-start'));
  assert.ok(rows);
  assert.ok(rows.props.style.some(style => style?.flex === 0));
});

test('joined-lead progress bars animate in a staggered sequence', () => {
  animationEffects.length = 0;
  animationConfigs.length = 0;
  const tree = TeamJoinedLeadsGraph({
    data: [
      { employeeId: 10, employeeName: 'SM A', activeLeadCount: 20, joinedLeadCount: 5 },
      { employeeId: 20, employeeName: 'SM B', activeLeadCount: 10, joinedLeadCount: 4 },
    ],
    loading: false,
    error: null,
  });
  const all = nodes(tree);

  assert.equal(all.filter(node => node.type === 'AnimatedView').length, 2);
  animationEffects.forEach(effect => effect());
  assert.deepEqual(animationConfigs.map(config => config.delay), [0, 75]);
  assert.ok(animationConfigs.every(config => config.duration === 700 && config.useNativeDriver === false));
});
