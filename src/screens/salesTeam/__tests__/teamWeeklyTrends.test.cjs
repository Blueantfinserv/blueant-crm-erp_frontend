const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const series = { points: Array.from({ length: 52 }, (_, index) => ({ month: `2026-${index + 1}`, label: `Week ${index + 1}`, count: null })), growth: null };
const hookState = [];
let hookIndex = 0;
function render(props, width = 1400) {
  const component = loadTs('src/screens/salesTeam/TeamWeeklyTrends.tsx', {
    react: { useState: initial => {
      const index = hookIndex++;
      if (!(index in hookState)) hookState[index] = initial;
      return [hookState[index], value => {
        hookState[index] = typeof value === 'function' ? value(hookState[index]) : value;
      }];
    } },
    'react/jsx-runtime': { jsx: (type, value) => ({ type, props: value }), jsxs: (type, value) => ({ type, props: value }) },
    'react-native': { StyleSheet: { create: value => value }, Text: 'Text', View: 'View', useWindowDimensions: () => ({ width }) },
    'react-native-paper': { Icon: 'Icon' },
    '../../components/LoadingSkeleton': { LoadingSkeleton: 'LoadingSkeleton', SkeletonBlock: 'SkeletonBlock' },
    '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection': { Trend: 'Trend' },
    '../../components/FilterActiveOutline': { FilterActiveOutline: 'FilterActiveOutline' },
    './TeamJoinedLeadsGraph': { TeamJoinedLeadsGraph: 'TeamJoinedLeadsGraph' },
  }).TeamWeeklyTrends;
  hookIndex = 0;
  return component({ clients: series, meetings: series, clientError: null, meetingError: null, ...props });
}
render.resetState = () => { hookState.length = 0; hookIndex = 0; };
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
  assert.equal(all.filter(node => node.type === 'Text' && /^Week \d/.test(node.props.children ?? '')).length, 0);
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
  assert.ok(trends.every(node => node.props.stacked && !node.props.compact && !node.props.dense && node.props.chartHeight === 100 && !node.props.horizontalScroll));
  assert.ok(trends.every(node => node.props.showValues === false && typeof node.props.onSelectPoint === 'function'));
  assert.equal(tree.props.children.filter(Boolean).length, 2);
  assert.equal(tree.props.children[0].props.children.props.children.length, 2);
  assert.equal(all.find(node => node.type === 'TeamJoinedLeadsGraph').props.mobile, true);
  assert.ok(tree.props.style.some(style => style?.marginHorizontal === 0));
});

test('trend cards and joined-leads graph have separate desktop and mobile sections', () => {
  const desktopTree = render({ clientLoading: false, meetingLoading: false }, 1400);
  const desktopLayout = desktopTree.props.children;
  assert.equal(desktopLayout.filter(Boolean).length, 2);
  assert.ok(desktopTree.props.style.some(style => style?.alignItems === 'stretch'));
  assert.ok(desktopLayout[0].props.style.some(style => style?.flex === 2));
  const desktopTrendStack = desktopLayout[0].props.children;
  assert.ok(desktopTrendStack.props.style.some(style => style?.flex === 1));
  assert.ok(desktopTrendStack.props.children.every(card => card.props.style.some(style => style?.flex === 1 && style.minHeight === 0)));
  assert.ok(desktopLayout[1].props.style.some(style => style?.flex === 1 && style.minHeight === 220));
  const trends = nodes(desktopLayout).filter(node => node.type === 'Trend');
  assert.ok(trends.every(node => node.props.chartHeight === 96));

  const mobileLayout = render({
    clientLoading: false,
    meetingLoading: false,
    joinedLeadStats: Array.from({ length: 5 }, (_, employeeId) => ({
      employeeId,
      employeeName: `SM ${employeeId}`,
      activeLeadCount: 20,
      joinedLeadCount: 5,
    })),
  }, 360).props.children;
  assert.equal(mobileLayout.filter(Boolean).length, 2);
  assert.ok(mobileLayout[0].props.style.some(style => style?.width === '100%' && style.height === 380 && style.minHeight === 380));
  assert.ok(mobileLayout[1].props.style.some(style => style?.width === '100%'));
  assert.ok(mobileLayout[1].props.style.some(style => style?.height === 296));
  const mobileTrendStack = mobileLayout[0].props.children;
  assert.ok(mobileTrendStack.props.style.some(style => style?.width === '100%' && style.flex === 0));
  assert.ok(mobileTrendStack.props.children.every(card => card.props.style.some(style => style?.flex === 0
    && style.flexBasis === 174 && style.height === 174 && style.minHeight === 174 && style.overflow === 'hidden')));
});

test('trend cards hide week captions, reduce values, show date ranges, and reserve the third slot for the joined-leads graph', () => {
  const onOpenJoinedLeads = () => {};
  const tree = render({
    clientLoading: false,
    meetingLoading: false,
    fromDate: '2026-09-28',
    toDate: '2026-12-16',
    joinedLeadStats: [{ employeeId: 10, employeeName: 'SM A', activeLeadCount: 20, joinedLeadCount: 4 }],
    onOpenJoinedLeads,
  }, 1400);
  const all = nodes(tree);
  const trends = all.filter(node => node.type === 'Trend');
  assert.equal(trends.length, 2);
  assert.ok(trends.every(node => !node.props.showPointLabels && node.props.valueFontSize === 10));
  assert.ok(trends.every(node => node.props.titleSuffix.props.children === '(28 Sept 2026 to 16 Dec 2026)'));
  assert.equal(all.filter(node => node.type === 'TeamJoinedLeadsGraph').length, 1);
  assert.deepEqual(all.find(node => node.type === 'TeamJoinedLeadsGraph').props.data, [
    { employeeId: 10, employeeName: 'SM A', activeLeadCount: 20, joinedLeadCount: 4 },
  ]);
  assert.equal(all.find(node => node.type === 'TeamJoinedLeadsGraph').props.mobile, false);
  assert.equal(all.find(node => node.type === 'TeamJoinedLeadsGraph').props.onSelectMember, onOpenJoinedLeads);
});

test('mobile trend loading skeletons fit all 52 weeks without horizontal scrolling or value placeholders', () => {
  const all = nodes(render({ clientLoading: true, meetingLoading: true }, 360));
  assert.equal(all.filter(node => node.type === 'ScrollView').length, 0);
  const skeletons = all.filter(node => node.type === 'LoadingSkeleton');
  assert.equal(skeletons.length, 2);
  assert.ok(skeletons.every(node => node.props.children.props.children.length === 52));
  assert.equal(all.filter(node => node.type === 'Text' && /^Week \d/.test(node.props.children ?? '')).length, 0);
});

test('third-row task panel reserves the released trend and joined-lead widths',()=>{
 const taskCard={type:'TaskPanel',props:{}};
 const tree=render({taskCard},1400);
 const [trends,parent]=tree.props.children;
 const [joined,tasks]=parent.props.children;
 assert.ok(parent.props.style.some(style=>style?.flex===1.8));
 assert.ok(trends.props.style.some(style=>style?.flex===1.2));
 assert.ok(joined.props.style.some(style=>style?.flex===0.7));
 assert.ok(tasks.props.style.some(style=>style?.flex===1.1));
 assert.equal(tasks.props.children,taskCard);
 const mobile=render({taskCard},360);
 assert.ok(mobile.props.children[1].props.style.some(style=>style?.width==='100%'&&style.flexBasis==='auto'&&style.height==='auto'&&style.flexShrink===0&&style.gap===8));
});

test('only the two trend cards display filter outlines when a salesperson is selected',()=>{
 const filtered=render({filterActive:true,taskCard:{type:'TaskPanel',props:{}}},1400);
 const all=nodes(filtered);
 assert.equal(all.filter(node=>node.type==='FilterActiveOutline').length,2);
 const teamPanel=filtered.props.children[1];
 assert.equal(nodes(teamPanel).filter(node=>node.type==='FilterActiveOutline').length,0);
 assert.equal(nodes(render({filterActive:false},1400)).filter(node=>node.type==='FilterActiveOutline').length,0);
});

test('selecting a week on mobile highlights only the tapped trend', () => {
  render.resetState();
  const points = Array.from({ length: 52 }, (_, index) => ({
    month: (() => {
      const date = new Date(2025, 11, 22 + index * 7);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    })(),
    label: index === 8 ? 'Feb 3rd week' : `Week ${index + 1}`,
    count: index + 10,
  }));
  const clients = { points, growth: null };
  const meetings = { points: points.map(point => ({ ...point, count: point.count * 2 })), growth: null };
  const initial = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360));
  const initialTrends = initial.filter(node => node.type === 'Trend');
  initialTrends[1].props.onSelectPoint(meetings.points[8]);

  const selected = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360));
  const trends = selected.filter(node => node.type === 'Trend');
  assert.equal(trends.length, 2);
  assert.equal(trends[0].props.selectedPointMonth, null);
  assert.equal(trends[0].props.tooltip, null);
  assert.equal(trends[1].props.selectedPointMonth, '2026-02-16');
  assert.equal(trends[0].props.selectedPointDetail, undefined);
  assert.equal(trends[1].props.selectedPointDetail, 'Feb 3rd week · Meetings: 36');
  assert.ok(trends.every(node => node.props.showValues === false && !node.props.horizontalScroll));
  trends[0].props.onSelectPoint(clients.points[9]);
  const switched = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360)).filter(node => node.type === 'Trend');
  assert.equal(switched[0].props.selectedPointMonth, points[9].month);
  assert.equal(switched[1].props.selectedPointMonth, null);
  assert.equal(switched[1].props.tooltip, null);
});

test('hovering one team trend keeps the tooltip isolated to that chart', () => {
  render.resetState();
  const points = Array.from({ length: 52 }, (_, index) => ({
    month: `2026-${index + 1}`,
    label: index === 8 ? 'Feb 3rd week' : `Week ${index + 1}`,
    count: index + 10,
  }));
  const clients = { points, growth: null };
  const meetings = { points: points.map(point => ({ ...point, count: point.count * 2 })), growth: null };

  const initial = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360));
  initial.filter(node => node.type === 'Trend')[0].props.onHoverPoint(points[8]);

  const hoveredClients = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360));
  const clientTrends = hoveredClients.filter(node => node.type === 'Trend');
  assert.equal(clientTrends[0].props.hoveredPointMonth, '2026-9');
  assert.equal(clientTrends[0].props.hoveredPointDetail, 'Feb 3rd week · Clients: 18');
  assert.equal(clientTrends[0].props.tooltip.title, 'Feb 3rd');
  assert.equal(clientTrends[0].props.tooltip.label, 'Clients');
  assert.equal(clientTrends[0].props.tooltip.value, '18');
  assert.equal(clientTrends[1].props.hoveredPointMonth, null);
  assert.equal(clientTrends[1].props.hoveredPointDetail, undefined);

  render.resetState();
  const initialMeetings = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360));
  initialMeetings.filter(node => node.type === 'Trend')[1].props.onHoverPoint(meetings.points[8]);
  const hoveredMeetings = nodes(render({ clients, meetings, clientLoading: false, meetingLoading: false }, 360));
  const meetingTrends = hoveredMeetings.filter(node => node.type === 'Trend');
  assert.equal(meetingTrends[0].props.hoveredPointMonth, null);
  assert.equal(meetingTrends[0].props.hoveredPointDetail, undefined);
  assert.equal(meetingTrends[1].props.hoveredPointMonth, '2026-9');
  assert.equal(meetingTrends[1].props.hoveredPointDetail, 'Feb 3rd week · Meetings: 36');
});
