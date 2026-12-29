const { withUiModules } = require('../../../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../TodayOverviewSection.tsx'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

let viewportWidth = 390;
const node = (type, props) => ({ type, props });
const dependencies = {
  react: { memo: component => component, useMemo: callback => callback() },
  'react/jsx-runtime': { jsx: node, jsxs: node },
  'react-native': {
    StyleSheet: { create: styles => styles },
    Text: 'Text',
    View: 'View',
    useWindowDimensions: () => ({ width: viewportWidth }),
  },
  '../../../../theme/theme': { theme: { colors: { text: '#111827' }, spacing: { xs: 4, sm: 8 } } },
  './TodayOverviewCard': {
    RankingCircle: 'RankingCircle',
    RankBlock: 'RankBlock',
    TodayOverviewCard: 'TodayOverviewCard',
  },
};
const component = {};
new Function('require', 'exports', output)(withUiModules((name) => {
  assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
  return dependencies[name];
}), component);

const cards = [
  { id: 'today' },
  { id: 'overdue' },
  { id: 'normal-pending-tasks' },
  { id: 'todo' },
  { id: 'future' },
  { id: 'all' },
  { id: 'rank', scoreDetails: { rank: 1, points: 10 } },
];

const getGrid = (tree) => {
  const pending = [tree];
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      pending.push(...current);
      continue;
    }
    if (current.type === 'View'
      && Array.isArray(current.props.style)
      && current.props.style.some(style => style?.flexWrap === 'wrap')
      && current.props.style.some(style => style?.gap === (viewportWidth < 768 ? 6 : 8))) return current;
    pending.push(current.props?.children);
  }
  return null;
};

const flattenChildren = (children) => Array.isArray(children)
  ? children.flatMap(flattenChildren)
  : [children];
const hasFlexBasis = (child, basis) => {
  const styles = Array.isArray(child.props.style) ? child.props.style : [child.props.style];
  return styles.some(style => style?.flexBasis === basis);
};

test('SM phone dashboard keeps six task cards in three columns with a full-width rank row', () => {
  viewportWidth = 390;
  const grid = getGrid(component.TodayOverviewSection({ cards, dashboardLayout: true }));
  assert.ok(grid);
  const children = flattenChildren(grid.props.children);
  assert.equal(children.length, 7);
  assert.ok(children.slice(0, 6).every(child => hasFlexBasis(child, '30%')));
  assert.ok(hasFlexBasis(children[6], '100%'));
  assert.ok(children.slice(0, 6).every(child => (
    child.props.children.type === 'TodayOverviewCard'
    && child.props.children.props.dashboardLayout
  )));
  assert.equal(children[6].props.children.type, 'RankBlock');
  assert.equal(children[6].props.children.props.compact, true);
});

test('SM tablet dashboard keeps its existing two-column card sizing', () => {
  viewportWidth = 900;
  const grid = getGrid(component.TodayOverviewSection({ cards, dashboardLayout: true }));
  assert.ok(grid);
  const children = flattenChildren(grid.props.children);
  assert.equal(children.length, 7);
  assert.ok(children.every(child => hasFlexBasis(child, '45%')));
  assert.equal(children[6].props.children.props.compact, false);
});

test('Pending Task opens the normal pending task filter', () => {
  viewportWidth = 1280;
  let selected;
  const grid = getGrid(component.TodayOverviewSection({ cards, dashboardLayout: true, onOpenTaskFilter: filter => { selected = filter; } }));
  const pending = flattenChildren(grid.props.children)[2].props.children;
  pending.props.onPress();
  assert.equal(selected, 'Pending');
});
