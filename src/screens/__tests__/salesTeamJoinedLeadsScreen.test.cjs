const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../salesTeam/__tests__/loadTs.cjs');

const prospects = [
  { leadId: 1, clientName: 'Joined prospect', assignedEmployeeName: 'SM A' },
  { leadId: 2, clientName: 'Other prospect', assignedEmployeeName: 'SM A' },
];
const joinedLeads = [prospects[0]];
const members = [{ employeeId: 10, employeeName: 'SM A' }];
const meetings = [{ meetingCode: 'M1' }];
const selectorCalls = [];
let viewportWidth = 1200;
const screen = loadTs('src/screens/SalesTeamJoinedLeadsScreen.tsx', {
  react: { useMemo: fn => fn(), useState: initial => [initial, () => {}] },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  'react-native': Object.assign(Object.fromEntries(['ActivityIndicator', 'FlatList', 'Pressable', 'Text', 'View'].map(type => [type, type])), {
    StyleSheet: { create: styles => styles },
    useWindowDimensions: () => ({ width: viewportWidth }),
  }),
  'react-native-paper': { Icon: 'Icon' },
  '../components/CustomDateRangeFilter': { CustomDateRangeFilter: 'CustomDateRangeFilter' },
  '../modules/salesManager/tasks/components/SalesTaskCard': { SalesTaskCard: 'SalesTaskCard' },
  './salesTeam/teamJoinedLeadSelectors': {
    buildTeamJoinedLeadDetails: (...args) => {
      selectorCalls.push(args);
      return [{ employeeId: 10, employeeName: 'SM A', joinedLeads }];
    },
  },
  './salesTeam/taskMapper': { mapTeamProspectToSalesTask: (item, index) => ({ id: item.leadId, index }) },
  './salesTeam/useTeamCreatedClients': { useTeamCreatedClients: () => ({ members, loading: false, error: null, reload: () => {} }) },
  './salesTeam/useTeamMeetingPerformance': { useTeamMeetingPerformance: () => ({ conductedMeetings: meetings, loading: false, error: null, retry: () => {} }) },
  './salesTeam/useTeamProspects': { useTeamProspects: () => ({ prospects, day: '2026-12-16', error: null, reload: () => {} }) },
}).SalesTeamJoinedLeadsScreen;

function find(node, type) {
  if (!node || typeof node !== 'object') return null;
  if (node.type === type) return node;
  for (const child of [node.props?.children].flat(Infinity)) {
    const result = find(child, type);
    if (result) return result;
  }
  return null;
}

test('joined-lead drilldown lists only matching leads and opens their details', () => {
  let backCount = 0, opened;
  const tree = screen({
    userId: 80,
    employeeId: 10,
    employeeName: 'SM A',
    onBack: () => { backCount++; },
    onOpenDetails: task => { opened = task; },
  });
  const list = find(tree, 'FlatList');

  assert.equal(selectorCalls.length, 1);
  assert.deepEqual(selectorCalls[0], [members, prospects, meetings]);
  assert.equal(list.props.numColumns, 3);
  assert.equal(list.props.columnWrapperStyle.gap, 10);
  assert.deepEqual(list.props.data, joinedLeads);
  const cell = list.props.renderItem({ item: joinedLeads[0], index: 0 });
  const card = find(cell, 'SalesTaskCard');
  assert.ok(cell.props.style.some(style => style?.maxWidth === '33.333333333333336%'));
  assert.equal(card.type, 'SalesTaskCard');
  assert.equal(card.props.task.id, 1);
  card.props.onOpenDetails(card.props.task);
  assert.equal(opened.id, 1);

  const backButton = find(tree, 'Pressable');
  backButton.props.onPress();
  assert.equal(backCount, 1);
});

test('joined-lead cards stay single-column on mobile', () => {
  viewportWidth = 360;
  try {
    const tree = screen({
      userId: 80,
      employeeId: 10,
      employeeName: 'SM A',
      onBack: () => {},
      onOpenDetails: () => {},
    });
    const list = find(tree, 'FlatList');
    assert.equal(list.props.numColumns, 1);
    assert.equal(list.props.columnWrapperStyle, undefined);
  } finally {
    viewportWidth = 1200;
  }
});
