const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

let width = 1280;
const node = (type, props) => ({ type, props });
const dependencies = {
  react: {},
  'react/jsx-runtime': { jsx: node, jsxs: node },
  'react-native': {
    ActivityIndicator: 'ActivityIndicator',
    StyleSheet: { create: value => value },
    Text: 'Text',
    View: 'View',
    useWindowDimensions: () => ({ width }),
  },
  'react-native-paper': { Icon: 'Icon' },
  '../../components/ui/Button': { Button: 'Button' },
  '../../components/ui/Surface': { Surface: 'Surface' },
  '../../components/ui/SearchField': { SearchField: 'SearchField' },
  '../../theme/designTokens': { fontTokens: { body: 14, bodySmall: 12, caption: 10 }, palette: { primary: '#3156C8', muted: '#697F9A', warning: '#B7791F' } },
};
const { TeamRecordsListLayout, teamRecordsListStyles } = loadTs('src/screens/salesTeam/TeamRecordsListLayout.tsx', dependencies);

function render(overrides = {}) {
  return TeamRecordsListLayout({
    title: 'Not Met (8w)',
    icon: 'account-group-outline',
    onBack: () => {},
    filters: { type: 'Filters' },
    panelTitle: 'Not Met (8w)',
    recordsLabel: '63 records',
    loading: false,
    error: null,
    loadingLabel: 'Loading clients…',
    onRetry: () => {},
    page: 0,
    pages: 2,
    onPageChange: () => {},
    children: { type: 'FlatList' },
    ...overrides,
  });
}

function nodes(value) {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(nodes);
  return [value, ...nodes(value.props?.children)];
}

function text(value) {
  if (Array.isArray(value)) return value.map(text).join('');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value && typeof value === 'object' ? text(value.props?.children) : '';
}

test('RM and SM lists share the same responsive header, records panel, and pagination shell', () => {
  width = 1280;
  const tree = render();
  assert.equal(tree.type, 'View');
  const desktopPanel = nodes(tree).find(item => item.type === 'View' && item.props.style?.some?.(style => style?.borderTopColor === '#10A447'));
  assert.equal(desktopPanel.props.style[0].flex, 1);
  assert.equal(nodes(tree).find(item => item.type === 'FlatList').type, 'FlatList');
  assert.deepEqual(teamRecordsListStyles.mobileListContent, { paddingHorizontal: 18 });

  width = 390;
  const mobileTree = render();
  assert.ok(mobileTree.props.style.some(style => style?.paddingHorizontal === 2));
  const mobilePanel = nodes(mobileTree).find(item => item.type === 'View' && item.props.style?.some?.(style => style?.borderTopColor === '#10A447'));
  assert.ok(mobilePanel.props.style.some(style => style?.borderTopWidth === 0));
});

test('shared pagination changes page and disables controls at the boundaries', () => {
  let selectedPage;
  const tree = render({ onPageChange: page => { selectedPage = page; } });
  const buttons = nodes(tree).filter(item => item.type === 'Pressable');
  buttons.find(button => text(button.props.children) === 'Next ›').props.onPress();
  assert.equal(selectedPage, 1);
  assert.equal(buttons.find(button => text(button.props.children) === '‹ Previous').props.disabled, true);

  const lastPage = nodes(render({ page: 1, pages: 2 })).filter(item => item.type === 'Pressable');
  assert.equal(lastPage.find(button => text(button.props.children) === 'Next ›').props.disabled, true);
});
