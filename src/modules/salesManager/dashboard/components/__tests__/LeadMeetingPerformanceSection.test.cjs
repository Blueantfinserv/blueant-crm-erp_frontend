const { withUiModules } = require('../../../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../LeadMeetingPerformanceSection.tsx'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const components = {};
let viewportWidth = 360;
const animationEffects = [], animationConfigs = [];
class FakeAnimatedValue { constructor(initial) { this.initial = initial; } setValue() {} interpolate(config) { return { initial: this.initial, ...config }; } }
const element = (type, props) => typeof type === 'function' ? type(props) : ({ type, props });
const dependencies = {
  react: { memo: component => component, useState: initial => [initial, () => {}], useRef: initial => ({ current: initial }), useEffect: effect => animationEffects.push(effect) },
  './MeetingStatusTrendsSection': { MeetingStatusTrendsSection: 'MeetingStatusTrendsSection' },
  './ClientContactCycleChart': { ClientContactCycleChart: 'ClientContactCycleChart' },
  'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'Fragment' },
  'react-native': {
    Pressable: 'Pressable',
    ScrollView: 'ScrollView',
    StyleSheet: { create: styles => styles },
    Animated: {
      Value: FakeAnimatedValue,
      View: 'AnimatedView',
      timing: (_value, config) => { animationConfigs.push(config); return { start() {}, stop() {} }; },
    },
    Easing: { out: easing => easing, cubic: 'cubic' },
    Text: 'Text',
    View: 'View',
    useWindowDimensions: () => ({ width: viewportWidth }),
  },
  'react-native-paper': { Icon: 'Icon' },
  'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
  '../../../../theme/theme': {
    theme: {
      colors: { text: '#111827' },
      spacing: { xs: 4, sm: 8, md: 12 },
      radius: { sm: 4, md: 8, lg: 12 },
      shadow: { card: {} },
    },
  },
};
new Function('require', 'exports', output)(withUiModules((name) => {
  assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
  return dependencies[name];
}), components);

const createTree = (
  onOpenList = () => {},
  meetingCounts = Array.from({ length: 10 }, (_, index) => index + 1),
  totalMeetingCount = null,
  outsideMeetingCounts,
) => components.LeadMeetingPerformanceSection({
  clientMetrics: [
    { label: 'This Week', value: 4, target: 2, period: 'thisWeek' },
    { label: 'This Month', value: 8, target: 8, period: 'thisMonth' },
    { label: 'Last Month', value: 6, target: 8, period: 'lastMonth' },
  ],
  meetingMetrics: [
    { label: 'Today', value: 2, target: 8, period: 'today' },
    { label: 'This Week', value: 5, target: 40, period: 'thisWeek' },
    { label: 'Last Month', value: 12, target: 160, period: 'lastMonth' },
  ],
  meetingCounts,
  outsideMeetingCounts,
  totalMeetingCount,
  onOpenList,
});

const collectNodes = (tree) => {
  const nodes = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    nodes.push(node);
    const children = typeof node.props?.children === 'function'
      ? node.props.children({ pressed: false })
      : node.props?.children;
    visit(children);
  };
  visit(tree);
  return nodes;
};

test('RM SC replaces only the graph content with contact cycles at the existing plot height', () => {
  const cycles = [{ label: 'Jan–Feb', total: 3, unique: 2, notMet: 1 }];
  for (viewportWidth of [320, 768, 1440]) {
    const props = { clientMetrics: [], meetingMetrics: [], meetingCounts: [], contactCycles: cycles, onOpenList() {} };
    const clientNodes = collectNodes(components.LeadMeetingPerformanceSection({ ...props, businessGeneratedLayout: true }));
    const graph = clientNodes.find(node => node.type === 'ClientContactCycleChart');
    assert.equal(graph.props.cycles, cycles);
    assert.equal(graph.props.height, viewportWidth < 768 ? 100 : 120);
    assert.equal(clientNodes.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel?.includes('meeting,')).length, 0);
    const smNodes = collectNodes(components.LeadMeetingPerformanceSection({ ...props, businessGeneratedLayout: false }));
    assert.ok(!smNodes.some(node => node.type === 'ClientContactCycleChart'));
  }
});

test('all summary metrics and all ten meeting bars navigate independently on mobile', () => {
  const calls = [];
  const pressables = collectNodes(createTree((listId, selection) => calls.push({ listId, selection })))
    .filter(node => node.type === 'Pressable')
    .map(node => node.props);
  assert.equal(pressables.length, 16);
  const targets = collectNodes(createTree())
    .filter(node => node.type === 'Text'
      && Array.isArray(node.props.children)
      && typeof node.props.children[0] === 'string'
      && node.props.children[0].trim().startsWith('/'));
  assert.deepEqual(targets.map(node => node.props.style[1].color), [
    '#16A34A', '#16A34A', '#DC2626', '#DC2626', '#DC2626', '#DC2626',
  ]);
  assert.ok(targets.every(node => node.props.style[0].fontSize === 12));
  const actualValues = collectNodes(createTree()).filter(node => node.type === 'Text'
    && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.fontSize === 20));
  assert.equal(actualValues.length, 6);
  pressables.forEach(pressable => pressable.onPress());
  assert.deepEqual(calls.slice(0, 3), [
    { listId: 'client-created-list', selection: { period: 'thisWeek' } },
    { listId: 'client-created-list', selection: { period: 'thisMonth' } },
    { listId: 'client-created-list', selection: { period: 'lastMonth' } },
  ]);
  assert.deepEqual(calls.slice(3, 6), [
    { listId: 'meeting-done-list', selection: { period: 'today' } },
    { listId: 'meeting-done-list', selection: { period: 'thisWeek' } },
    { listId: 'meeting-done-list', selection: { period: 'lastMonth' } },
  ]);
  assert.deepEqual(calls.slice(6), Array.from({ length: 10 }, (_, index) => ({
    listId: 'meeting-number-list',
    selection: { meetingNumber: index + 1 },
  })));
});

test('responsive structure switches at mobile, tablet, laptop, and desktop widths', () => {
  for (const [width, isMobile, isTablet, isDesktop] of [
    [320, true, false, false],
    [360, true, false, false],
    [430, true, false, false],
    [900, false, true, false],
    [1100, false, false, true],
    [1280, false, false, true],
  ]) {
    viewportWidth = width;
    const nodes = collectNodes(createTree());
    const chartScroll = nodes.find(node => node.type === 'ScrollView');
    const sectionContent = nodes.find(node => node.type === 'View'
      && Array.isArray(node.props.style)
      && node.props.style.some(style => style && style.width === '100%' && style.gap === 8));
    const metricCards = nodes.find(node => node.type === 'View'
      && Array.isArray(node.props.style)
      && node.props.style.some(style => style && style.minWidth === 0 && style.gap === 4));

    assert.equal(chartScroll.props.showsHorizontalScrollIndicator, isMobile);
    if (isMobile) {
      const mobilePlot = nodes.find(node => node.type === 'View' && Array.isArray(node.props.style)
        && node.props.style.some(style => style && style.width === viewportWidth - 48));
      const plotStyle = Object.assign({}, ...mobilePlot.props.style.filter(Boolean));
      assert.equal(plotStyle.width, viewportWidth - 48);
      assert.equal(plotStyle.minWidth, 0);
      assert.equal(plotStyle.flexBasis, viewportWidth - 48);
      assert.equal(plotStyle.flexGrow, 0);
      assert.equal(plotStyle.flexShrink, 0);
      const mobileBars = nodes.filter(node => node.type === 'LinearGradient'
        && Array.isArray(node.props.style)
        && node.props.style.some(style => style && style.width === '52%'));
      assert.equal(mobileBars.length, 10);
      const metricSummaryCards = nodes.filter(node => node.type === 'View'
        && Array.isArray(node.props.style)
        && node.props.style.some(style => style && style.borderLeftWidth === 4));
      assert.equal(metricSummaryCards.length, 2);
      assert.ok(metricSummaryCards.every(node => node.props.style.some(style => style && style.paddingVertical === 2)));
      assert.ok(metricSummaryCards.every(node => node.props.style.some(style => style && style.gap === 0)));
      assert.ok(chartScroll.props.style.some(style => style && style.minHeight === 136));
      const mobileGraph = nodes.filter(node => node.type === 'View'
        && Array.isArray(node.props.style)
        && node.props.style.some(style => style && style.height === 100));
      assert.equal(mobileGraph.length, 2);
      const body = nodes.find(node => node.type === 'View' && Array.isArray(node.props.style)
        && node.props.style.some(style => style && style.marginTop === 20));
      assert.ok(body.props.style.some(style => style && style.transform?.[0]?.translateY === 0));
    }
    assert.equal(nodes.some(node => node.type === 'View'
      && Array.isArray(node.props.style)
      && node.props.style.some(style => style && style.width === 620)), false);
    assert.equal(Boolean(metricCards?.props.style.some(style => style && style.flexDirection === 'row')), isTablet);
    assert.equal(Boolean(sectionContent?.props.style.some(style => style && style.flexDirection === 'row')), isDesktop);
    if (!isMobile) {
      const graphViews = nodes.filter(node => node.type === 'View'
        && Array.isArray(node.props.style)
        && node.props.style.some(style => style && style.height === 120));
      assert.equal(graphViews.length, 2);
    }
  }
});

test('total meeting badge shows the supplied conducted total, zero and loading at every width', () => {
  for (viewportWidth of [320, 900, 1440]) {
    for (const total of [null, 0, 60, 1523]) {
      const nodes = collectNodes(createTree(() => {}, [39, 9, 1, 0, 0, 0, 0, 0, 0, 0], total));
      const badge = nodes.find(node => node.props?.testID === 'total-meeting-count');
      assert.ok(badge);
      assert.equal(badge.props.accessibilityLabel, `Prospect Meeting Count: ${total === null ? 'loading' : total}`);
      const values = collectNodes(badge).filter(node => node.type === 'Text').map(node => node.props.children);
      assert.deepEqual(values, [total === null ? '—' : total.toLocaleString('en-IN')]);
    }
  }
});

test('mobile active-prospect bar labels shrink without changing desktop labels', () => {
  for (const [width, expectedBarSize, expectedOutsideSize] of [[360, 9, 7], [1440, 11, 8]]) {
    viewportWidth = width;
    const nodes = collectNodes(createTree(() => {}, Array(10).fill(10), 100, [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    const activeCount = nodes.find(node => node.props?.testID === 'meeting-active-count-1');
    const outsideCount = nodes.find(node => node.props?.testID === 'meeting-outside-count-1');
    assert.ok(activeCount.props.style.some(style => style?.fontSize === expectedBarSize));
    assert.equal(outsideCount,undefined);
  }
});

test('RM SC layout matches side card sizes and gives the graph twice their width', () => {
  viewportWidth = 1440;
  const tree = components.LeadMeetingPerformanceSection({ clientMetrics: [
    {label:'Total',value:4},
  ], meetingMetrics: [], meetingCounts: [], businessSummary: { type: 'BusinessSummary', props: {} },
    clientMeetingTrends: { status: { once: 5, notMet: 10 }, clients: {}, meetings: {} }, clientMetricTitle: 'Converted Leads', onOpenList: () => {} });
  const nodes = collectNodes(tree);
  const side = nodes.find(node => node.type === 'View' && Array.isArray(node.props.children)
    && node.props.children[0]?.type === 'MeetingStatusTrendsSection');
  assert.ok(side);
  assert.equal(side.props.children[0].props.statusOnly, true);
  const content = nodes.find(node => node.type === 'View' && Array.isArray(node.props.children) && node.props.children.includes(side));
  assert.equal(content.props.children.length, 3);
  assert.equal(Object.assign({},...content.props.children[0].props.style.filter(Boolean)).flex,1);
  assert.equal(Object.assign({},...content.props.children[1].props.style.filter(Boolean)).flex,2);
  assert.equal(side.props.children[0].props.statusHeight,112);
  assert.ok(side.props.style.some(style => style?.flex === 1));
  assert.ok(collectNodes(side).some(node => node.type === 'Text' && node.props.children === 'Converted Leads'));
  assert.ok(collectNodes(side).some(node => node.type === 'Text' && node.props.children === 4));
});

test('RM-TL keeps three columns and fits three summary cards inside the previous height', () => {
  viewportWidth = 1440;
  const flatten = node => Object.assign({}, ...node.props.style.filter(Boolean));
  const tree = components.LeadMeetingPerformanceSection({
    rmTlLayout: true, businessGeneratedLayout: true, contactCycles: [],
    clientMetrics: [{label:'This Week',value:1,target:2}], meetingMetrics: [], meetingCounts: [],
    businessSummary: {type:'BusinessSummary',props:{height:(228-8)/3}},
    clientMeetingTrends: {status:{once:5,notMet:10},clients:{},meetings:{}},
  });
  const nodes = collectNodes(tree);
  assert.equal(nodes.some(node => node.type === 'MeetingStatusTrendsSection'), false);
  const heading = nodes.find(node => node.type === 'Text' && node.props.children === 'Last Week Meeting Bifurcation');
  assert.ok(heading);
  const content = nodes.find(node => node.type === 'View' && Array.isArray(node.props.style)
    && flatten(node).height === 228 && flatten(node).flexDirection === 'row');
  assert.ok(content);
  const [left, chart, right] = content.props.children;
  assert.equal(flatten(left).flex, 1);
  assert.equal(flatten(chart).flex, 2);
  assert.equal(flatten(right).flex, 1);
  const cards = left.props.children.filter(Boolean);
  assert.equal(cards.length, 3);
  assert.equal(cards[0].type, 'BusinessSummary');
  assert.ok(collectNodes(cards[1]).some(node => node.props.children === 'Meeting Conducted'));
  assert.ok(collectNodes(cards[2]).some(node => node.props.children === 'Client Created'));
  assert.equal(cards[0].props.height, flatten(cards[1]).height);
  assert.equal(flatten(cards[1]).height, flatten(cards[2]).height);
  assert.equal(cards[0].props.height + flatten(cards[1]).height + flatten(cards[2]).height + flatten(left).gap * 2, 228);
  assert.equal(collectNodes(right).some(node => node.props.children === 'Client Created'), false);
});

test('meeting chart uses twenty-count intervals through at least 100', () => {
  const nodes = collectNodes(createTree(() => {}, [21, 11, 15, 11, 3, 1, 1, 0, 0, 0]));
  const labels = nodes
    .filter(node => node.type === 'Text'
      && Array.isArray(node.props.style)
      && node.props.style.some(style => style && style.right === 3))
    .map(node => node.props.children);
  const gridLines = nodes.filter(node => node.type === 'View'
    && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.borderTopColor === '#DBE6F6'));

  assert.deepEqual(labels, [100, 80, 60, 40, 20, 0]);
  const positions = nodes.filter(node => node.type === 'Text'
    && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.right === 3))
    .map(node => node.props.style.find(style => typeof style?.bottom === 'number').bottom);
  assert.deepEqual(positions, [113, 89, 65, 41, 17, -7]);
  assert.equal(gridLines.length, 6);
  assert.ok(gridLines.every(node => node.props.style.some(style => style && style.borderTopWidth === 0.5 && style.borderStyle === 'dashed')));
});

test('103 clients extend the scale to 120 while retaining twenty-count intervals', () => {
  const nodes = collectNodes(createTree(() => {}, [103, 35, 20, 13, 6, 3, 0, 1, 1, 0]));
  const labels = nodes.filter(node => node.type === 'Text' && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.right === 3)).map(node => node.props.children);
  assert.deepEqual(labels, [120, 100, 80, 60, 40, 20, 0]);
});

test('zero-count bars are disabled and the pressed nonzero bar glows only while pressed', () => {
  const calls = [];
  const counts = Array(10).fill(0);
  counts[8] = 3;
  const treeNodes = collectNodes(createTree((listId, selection) => calls.push({ listId, selection }), counts));
  const barPressables = treeNodes.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel.includes('meeting,'));

  assert.equal(barPressables.length, 10);
  assert.ok(barPressables.slice(0, 8).every(node => node.props.disabled && !node.props.onPress));
  assert.ok(barPressables[9].props.disabled && !barPressables[9].props.onPress);
  const getGlowingBars = (nodes) => nodes.filter(node => (node.type === 'View' || node.type === 'LinearGradient')
    && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.shadowColor === '#2563EB'));
  const pressedBarNodes = collectNodes(barPressables[8].props.children({ pressed: true }));
  const releasedBarNodes = collectNodes(barPressables[8].props.children({ pressed: false }));
  assert.equal(getGlowingBars(pressedBarNodes).length, 1);
  assert.equal(getGlowingBars(releasedBarNodes).length, 0);
  barPressables[8].props.onPress();
  assert.deepEqual(calls, [{ listId: 'meeting-number-list', selection: { meetingNumber: 9 } }]);
});
test('graph renders only blue bars and never renders legacy outside-prospect indicators', () => {
 for(viewportWidth of [320,1440]){
  const nodes=collectNodes(components.LeadMeetingPerformanceSection({clientMetrics:[],meetingMetrics:[],meetingCounts:[78,70,55,35,17,6,1,1,0,0],outsideMeetingCounts:[5,3,2,1,0,0,0,0,0,0],onOpenList:()=>{}}));
  assert.equal(nodes.filter(node=>node.props.testID?.startsWith('meeting-outside-')).length,0);
  assert.equal(nodes.some(node=>node.props.children==='Outside active prospects'),false);
  assert.equal(nodes.find(node=>node.props.testID==='meeting-active-count-1').props.children,78);
 }
});

test('chart-only mode keeps the ten-bar scorecard without metric cards or drilldown handlers', () => {
  for (const [width, height] of [[360, 130], [1200, 130]]) {
    viewportWidth = width;
    const nodes = collectNodes(components.LeadMeetingPerformanceSection({
      chartOnly: true,
      chartTitle: 'Total Prospect Meeting Count',
      clientMetrics: [],
      meetingMetrics: [],
      meetingCounts: [2,1,0,0,0,0,0,0,0,0],
      outsideMeetingCounts: Array(10).fill(0),
      totalMeetingCount: 2,
    }));
    assert.ok(!nodes.some(node => node.props?.accessibilityRole === 'header' && node.props.children === 'Sales Scorecard'));
    assert.ok(!nodes.some(node => node.type === 'View' && node.props.style?.some?.(style => style?.borderLeftWidth === 4)));
    assert.ok(nodes.some(node => node.type === 'Text' && node.props.children === 'Total Prospect Meeting Count'));
    assert.equal(nodes.find(node => node.props?.testID === 'total-meeting-count').props.accessibilityLabel, 'Total Prospect Meeting Count: 2');
    const bars = nodes.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel?.includes(' meeting,'));
    assert.equal(bars.length, 10);
    assert.ok(bars.every(bar => bar.props.disabled && !bar.props.onPress));
    const graphViews = nodes.filter(node => node.type === 'View' && node.props.style?.some?.(style => style?.height === height));
    assert.equal(graphViews.length, 2);
  }
});

test('team meeting bars animate upward in a left-to-right stagger', () => {
  animationEffects.length = 0;
  animationConfigs.length = 0;
  viewportWidth = 1200;
  const nodes = collectNodes(components.LeadMeetingPerformanceSection({
    chartOnly: true,
    animateBars: true,
    clientMetrics: [],
    meetingMetrics: [],
    meetingCounts: Array.from({ length: 10 }, (_, index) => index + 1),
    outsideMeetingCounts: Array(10).fill(0),
  }));
  assert.equal(nodes.filter(node => node.type === 'AnimatedView').length, 10);
  animationEffects.forEach(effect => effect());
  assert.deepEqual(animationConfigs.map(config => config.delay), Array.from({ length: 10 }, (_, index) => index * 75));
  assert.ok(animationConfigs.every(config => config.duration === 650 && config.useNativeDriver === false));
});

test('team chart uses seventy-count y-axis intervals without changing the Sales Manager scale', () => {
  viewportWidth = 1200;
  const teamNodes = collectNodes(components.LeadMeetingPerformanceSection({
    chartOnly: true,
    clientMetrics: [],
    meetingMetrics: [],
    meetingCounts: [438, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  }));
  const teamTicks = teamNodes.filter(node => node.type === 'Text'
    && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.right === 3))
    .map(node => node.props.children);
  assert.deepEqual(teamTicks, [420, 350, 280, 210, 140, 70, 0]);

  const managerNodes = collectNodes(createTree(() => {}, [438, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  const managerTicks = managerNodes.filter(node => node.type === 'Text'
    && Array.isArray(node.props.style)
    && node.props.style.some(style => style && style.right === 3))
    .map(node => node.props.children);
  assert.deepEqual(managerTicks, [440, 420, 400, 380, 360, 340, 320, 300, 280, 260, 240, 220, 200, 180, 160, 140, 120, 100, 80, 60, 40, 20, 0]);
});

test('half-width paired bars open cumulative and exact-frequency lists independently',()=>{
 for(viewportWidth of [320,1440]){
  const calls=[];
  const nodes=collectNodes(components.LeadMeetingPerformanceSection({chartOnly:true,clientMetrics:[],meetingMetrics:[],meetingCounts:[393,370,285,0,0,0,0,0,0,0],exactMeetingCounts:[23,85,285,0,0,0,0,0,0,0],onOpenList:(id,selection)=>calls.push({id,selection})}));
  const exact=nodes.find(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.startsWith('Exactly 1 meetings'));
  exact.props.onPress();assert.deepEqual(calls[0],{id:'meeting-number-list',selection:{meetingNumber:1,meetingCountMode:'exact'}});
  const cumulative=nodes.find(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.startsWith('1st meeting,'));
  cumulative.props.onPress();assert.deepEqual(calls[1],{id:'meeting-number-list',selection:{meetingNumber:1}});
  assert.equal(nodes.find(node=>node.props.testID==='meeting-exact-count-1').props.children,23);
  assert.equal(nodes.find(node=>node.props.testID==='meeting-active-count-1').props.children,393);
  assert.ok(nodes.find(node=>node.props.testID==='meeting-active-bar-1').props.style.some(style=>style?.maxWidth===27));
  const primary=nodes.find(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.startsWith('1st meeting,'));
  const exactPressable=nodes.find(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.startsWith('Exactly 1 meetings,'));
  assert.ok(primary.props.style.some(style=>style?.transform?.[0]?.translateX===6));
  assert.ok(exactPressable.props.style.some(style=>style?.transform?.[0]?.translateX===-6));
  assert.ok(nodes.find(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.startsWith('Exactly 4 meetings')).props.disabled);
 }
});
