const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

function component() {
  return loadTs('src/screens/salesTeam/TeamProspectMeetingCount.tsx', {
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'react-native': { Pressable: 'Pressable', StyleSheet: { create: value => value }, Text: 'Text', View: 'View' },
    'react-native-paper': { Icon: 'Icon' },
    '../../components/LoadingSkeleton': { LoadingSkeleton: 'LoadingSkeleton', SkeletonBlock: 'SkeletonBlock' },
    '../../modules/salesManager/dashboard/components/LeadMeetingPerformanceSection': { LeadMeetingPerformanceSection: 'LeadMeetingPerformanceSection' },
  }).TeamProspectMeetingCount;
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
const performance = { loading: true, error: null, meetingCounts: Array(10).fill(null), outsideMeetingCounts: Array(10).fill(null), totalMeetingCount: null, retry() {} };

test('meeting count graph shows a chart-shaped skeleton while history loads', () => {
  const all = nodes(component()({ performance, prospects: null, prospectError: null, onRetryProspects() {}, onOpenMeetingCount() {} }));
  assert.ok(all.some(node => node.type === 'Text' && node.props.children === 'Total Prospect Meeting Count'));
  assert.equal(all.filter(node => node.type === 'LoadingSkeleton').length, 2);
  assert.equal(all.filter(node => node.type === 'SkeletonBlock').length, 28);
  assert.equal(all.some(node => node.type === 'LeadMeetingPerformanceSection'), false);
});

test('loaded graph data replaces skeletons; errors retain retry feedback instead', () => {
  const open = component();
  const loaded = { ...performance, loading: false, meetingCounts: Array(10).fill(0), outsideMeetingCounts: Array(10).fill(0), totalMeetingCount: 0 };
  const all = nodes(open({ performance: loaded, prospects: [], prospectError: null, onRetryProspects() {}, onOpenMeetingCount() {} }));
  assert.ok(all.some(node => node.type === 'LeadMeetingPerformanceSection'));
  assert.equal(all.some(node => node.type === 'LoadingSkeleton'), false);
  const error = nodes(open({ performance: { ...performance, error: 'History failed' }, prospects: [], prospectError: null, onRetryProspects() {}, onOpenMeetingCount() {} }));
  assert.ok(error.some(node => node.type === 'LeadMeetingPerformanceSection'));
  assert.ok(error.some(node => node.type === 'Pressable'));
  assert.equal(error.some(node => node.type === 'LoadingSkeleton'), false);
});
