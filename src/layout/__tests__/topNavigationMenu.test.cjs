const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../../screens/salesTeam/__tests__/loadTs.cjs');

function harness(width = 390, role = 'SM_TL') {
  const states = [];
  let cursor = 0, loggedOut = 0, profileOpened = 0, refreshes = 0;
  const element = (type, props) => ({ type, props });
  const { TopNavigation } = loadTs('src/layout/TopNavigation.tsx', {
    react: { useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; }, useEffect() {}, useRef: value => ({ current: value }) },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', Modal: 'Modal', Image: 'Image', ScrollView: 'ScrollView', StyleSheet: { create: x => x }, useWindowDimensions: () => ({ width }) },
    'react-native-paper': { Icon: 'Icon' },
    'react-native-svg': { Path: 'Path', Svg: 'Svg' },
    '../../assets/blueAnt.png': 1,
    'src/constants/shellColors.ts': { shellColors: {} },
    'src/theme/theme.ts': { theme: { colors: {}, spacing: {}, radius: {}, shadow: { card: {} } } },
    'src/theme/ThemeProvider.tsx': { useAppTheme: () => ({ isDark: false, toggleMode() {} }) },
    'src/utils/hardRefresh.ts': { hardRefresh: async () => { refreshes++; } },
  });
  const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.props?.children)] : [];
  const text = node => Array.isArray(node) ? node.map(text).join('') : typeof node === 'string' ? node : node && typeof node === 'object' ? text(node.props?.children) : '';
  const render = () => { cursor = 0; return nodes(TopNavigation({ currentDate: '', tabs: [{ key: 'tasks', label: 'Tasks' }], activeTab: 'tasks', onTabPress() {}, hideNavigation: true, user: { role, fullName: 'Test Team Leader' }, onLogout: () => loggedOut++, onProfilePress: () => profileOpened++ })); };
  return { render, nodes, text, loggedOut: () => loggedOut, profileOpened: () => profileOpened, refreshes: () => refreshes };
}

test('every role gets a working mobile hard refresh button beside the theme toggle', async () => {
  const { AUTH_ROLES } = loadTs('src/types/auth.ts');
  for (const role of AUTH_ROLES) {
    const h = harness(390, role);
    const button = h.render().find(node => node.props?.accessibilityLabel === 'Hard refresh app');
    assert.ok(button, role);
    await button.props.onPress();
    assert.equal(h.refreshes(), 1, role);
  }
  assert.equal(harness(1200).render().some(node => node.props?.accessibilityLabel === 'Hard refresh app'), false);
});

test('repeated taps do not start overlapping app reloads', async () => {
  const h = harness();
  const button = h.render().find(node => node.props?.accessibilityLabel === 'Hard refresh app');
  await Promise.all([button.props.onPress(), button.props.onPress()]);
  assert.equal(h.refreshes(), 1);
});

test('SM-TL mobile header exposes only My Profile and Logout despite hidden workspace navigation', () => {
  const h = harness();
  h.render().find(node => node.props?.accessibilityLabel === 'Open menu').props.onPress();
  const menu = h.render().find(node => node.props?.nativeID === 'blueant-navigation-menu');
  const entries = h.nodes(menu).filter(node => node.type === 'Pressable');
  assert.deepEqual(entries.map(h.text), ['My Profile', 'Logout']);
  entries[0].props.onPress();
  assert.equal(h.profileOpened(), 1);
  assert.ok(h.render().some(node => node.type === 'Modal' && node.props.visible === true && h.nodes(node).some(child => child.props?.nativeID === 'blueant-profile-card')));
  h.render().find(node => node.props?.accessibilityLabel === 'Open menu').props.onPress();
  const reopened = h.render().find(node => node.props?.nativeID === 'blueant-navigation-menu');
  h.nodes(reopened).find(node => node.type === 'Pressable' && h.text(node) === 'Logout').props.onPress();
  assert.equal(h.loggedOut(), 1);
});

test('desktop SM-TL and other hidden-navigation roles keep their existing header behavior', () => {
  assert.equal(harness(1200).render().some(node => node.props?.accessibilityLabel === 'Open menu'), false);
  assert.equal(harness(390, 'SM_HEAD').render().some(node => node.props?.accessibilityLabel === 'Open menu'), false);
});
