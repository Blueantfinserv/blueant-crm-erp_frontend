const { withUiModules } = require('../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

let width = 1440;
const element = (type, props) => typeof type === 'function' ? type(props) : ({ type, props });
const dependencies = {
  react: { useState: () => [null, () => {}] },
  'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'Fragment' },
  'react-native': {
    Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
    StyleSheet: { create: styles => styles }, useWindowDimensions: () => ({ width }),
  },
  'react-native-paper': { Icon: 'Icon' },
  '../../modules/salesManager/dashboard/components/MeetingStatusTrendsSection': { Trend: 'Trend' },
  './businessGenerated': { BUSINESS_CATEGORIES: [], netTrendAmount: () => 0 },
  './dashboardTargets': {
    cumulativeBusinessTargets: role => role === 'SALES_COORDINATOR' ? { sip: 15000, lumpsum: 200000 } : { sip: 25000, lumpsum: 500000 },
    businessTargets: (role, period) => ({
      ...(role === 'SALES_COORDINATOR'
        ? {
          WTD: { sip: 15000, lumpsum: 200000 },
          YTD: { sip: 500000, lumpsum: 10000000 },
        }
        : {
        WTD: { sip: 25000, lumpsum: 500000 },
        YTD: { sip: 1200000, lumpsum: 2500000 },
        }),
    })[period],
  },
};
const source = fs.readFileSync(path.join(__dirname, 'BusinessGeneratedWidgets.tsx'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const exported = {};
new Function('require', 'exports', output)(withUiModules((name) => {
  assert.ok(name in dependencies, name);
  return dependencies[name];
}), exported);

function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}

const style = node => Object.assign({}, ...(Array.isArray(node.props.style) ? node.props.style : [node.props.style]).filter(Boolean));
const model = {
  ready: true,
  error: null,
  periods: [
    { period: 'WTD', label: 'Week till date', amount: 0, complete: true, entries: [] },
    { period: 'YTD', label: 'Year till date', amount: 88000, complete: true, entries: [] },
  ],
};

test('business summary keeps its outer card geometry and presents net totals with both targets', () => {
  width = 1440;
  const all = nodes(exported.BusinessGeneratedSummary({ model, role: 'RELATIONSHIP_MANAGER' }));
  const card = all.find(node => node.type === 'View' && style(node).height === 112);
  assert.ok(card);
  assert.equal(style(card).borderRadius, 15);
  assert.equal(style(card).paddingHorizontal, 8);

  const periods = all.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel?.includes('Open transactions.'));
  assert.deepEqual(periods.map(node => node.props.accessibilityLabel.split(' net business')[0]), ['Week till date', 'Year till date']);
  assert.ok(periods[0].props.accessibilityLabel.includes('SIP ₹25,000. Lumpsum ₹5,00,000.'));
  assert.ok(periods[1].props.accessibilityLabel.includes('SIP ₹12,00,000. Lumpsum ₹25,00,000.'));
  assert.ok(all.some(node => node.type === 'Text' && node.props.children === '₹0'));
  assert.equal(all.filter(node => node.type === 'Text' && node.props.children === '₹88,000').length, 1);
  assert.equal(all.filter(node => node.type === 'Text' && node.props.children === 'SIP').length, 2);
  assert.equal(all.filter(node => node.type === 'Text' && node.props.children === 'Lumpsum').length, 2);
  const breakdowns = all.filter(node => node.type === 'View' && style(node).marginHorizontal === 4);
  assert.equal(breakdowns.length, 2);
  assert.deepEqual(all.filter(node => node.type === 'Text' && /^\u20B9(?:25,000|5,00,000|12,00,000|25,00,000)$/.test(node.props.children)).map(node => node.props.children), [
    '₹25,000', '₹5,00,000', '₹12,00,000', '₹25,00,000',
  ]);

  const coordinator = nodes(exported.BusinessGeneratedSummary({ model, role: 'SALES_COORDINATOR' }));
  assert.deepEqual(coordinator.filter(node => node.type === 'Text' && /^\u20B9(?:15,000|2,00,000|5,00,000|1,00,00,000)$/.test(node.props.children)).map(node => node.props.children), [
    '₹15,000', '₹2,00,000', '₹5,00,000', '₹1,00,00,000',
  ]);
});
