const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const series = { points: Array.from({ length: 12 }, (_, index) => ({ month: `2026-${index + 1}`, label: `Week ${index + 1}`, count: null })), growth: null };
function render(props, width = 1400) {
  const component = loadTs('src/screens/salesTeam/TeamWeeklyTrends.tsx', {
    'react/jsx-runtime': { jsx: (type, value) => ({ type, props: value }), jsxs: (type, value) => ({ type, props: value }) },
    'react-native': { ScrollView: 'ScrollView', StyleSheet: { create: value => value }, Text: 'Text', View: 'View', useWindowDimensions: () => ({ width }) },
    'react-native-paper': { Icon: 'Icon' },
    '../../components/LoadingSkeleton': { LoadingSkeleton: 'LoadingSkeleton', SkeletonBlock: 'SkeletonBlock' },
    '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection': { Trend: 'Trend' },
  }).TeamWeeklyTrends;
  return component({ clients: series, meetings: series, clientError: null, meetingError: null, ...props });
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  const renderedComponent = typeof tree.type === 'function' ? tree.type(tree.props) : null;
  return [tree, ...nodes(tree.props?.children), ...nodes(renderedComponent)];
}

test('weekly trend cards show skeletons until each source is ready independently', () => {
  const all = nodes(render({ clientLoading: true, meetingLoading: false }));
  assert.equal(all.filter(node => node.type === 'LoadingSkeleton').length, 1);
  assert.equal(all.filter(node => node.type === 'Trend').length, 1);
  assert.ok(all.some(node => node.props?.children === 'Week 12'));
});

test('trend source errors take precedence over loading skeletons', () => {
  const all = nodes(render({ clientLoading: true, meetingLoading: true, clientError: 'Clients failed' }));
  assert.equal(all.filter(node => node.type === 'LoadingSkeleton').length, 1);
  assert.equal(all.filter(node => node.type === 'Text' && node.props.accessibilityRole === 'alert').length, 1);
});

test('trend cards stack at mobile widths and retain readable chart sizing', () => {
  const tree = render({ clientLoading: false, meetingLoading: false }, 360);
  const all = nodes(tree);
  assert.ok(tree.props.style.some(style => style?.flexDirection === 'column'));
  const trends = all.filter(node => node.type === 'Trend');
  assert.equal(trends.length, 2);
  assert.ok(trends.every(node => node.props.stacked && !node.props.compact && !node.props.dense && node.props.chartHeight === 56 && node.props.horizontalScroll));
  assert.ok(tree.props.style.some(style => style?.marginHorizontal === 0));
});

test('mobile trend loading skeletons also scroll horizontally through all twelve weeks', () => {
  const all = nodes(render({ clientLoading: true, meetingLoading: true }, 360));
  const scrolls = all.filter(node => node.type === 'ScrollView');
  assert.equal(scrolls.length, 2);
  assert.ok(scrolls.every(node => node.props.horizontal && node.props.showsHorizontalScrollIndicator));
  assert.ok(scrolls.every(node => node.props.children.type === 'LoadingSkeleton'
    && node.props.children.props.style.some(style => style?.width === 624)));
  assert.ok(all.some(node => node.type === 'Text' && node.props.children === 'Week 12'));
});
