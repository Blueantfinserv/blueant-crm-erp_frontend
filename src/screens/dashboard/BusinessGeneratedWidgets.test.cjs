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
  './businessGenerated': {
    BUSINESS_CATEGORIES: [],
    summarizeBusiness: entries => entries,
    netTrendAmount: (entries, kind) => {
      const categories = kind === 'sip' ? ['sip', 'sipStop'] : ['lumpsum', 'broker', 'redeem'];
      const relevant = entries.filter(entry => categories.includes(entry.category));
      return relevant.some(entry => entry.amount === null)
        ? null
        : relevant.reduce((total, entry) => total + entry.amount, 0);
    },
  },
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

const style = node => {
  const value = typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style;
  return Object.assign({}, ...(Array.isArray(value) ? value : [value]).filter(Boolean));
};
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
  assert.ok(periods[0].props.accessibilityLabel.includes('SIP target ₹25,000. Lumpsum target ₹5,00,000.'));
  assert.ok(periods[1].props.accessibilityLabel.includes('SIP target ₹12,00,000. Lumpsum target ₹25,00,000.'));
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

test('compact RM-TL business summary uses one third of the column without changing the default', () => {
  const compact = exported.BusinessGeneratedSummary({model,role:'RELATIONSHIP_MANAGER',showYearToDate:false,compact:true});
  const standard = exported.BusinessGeneratedSummary({model,role:'RELATIONSHIP_MANAGER',showYearToDate:false});
  assert.equal(style(compact).height,(228-8)/3);
  assert.equal(style(standard).height,112);
});

test('compact RM-TL summary labels targets and splits reported SIP and business values', () => {
  const compactModel = {
    ...model,
    periods: [{ ...model.periods[0], amount: 665000, complete: true, entries: [],
      actuals: { sip: 530000, lumpsumAndBroker: 135000 } }],
  };
  const all = nodes(exported.BusinessGeneratedSummary({
    model: compactModel,
    role: 'RELATIONSHIP_MANAGER',
    showYearToDate: false,
    compact: true,
    targets: { WTD: { sip: 540000, lumpsum: 10200000 } },
  }));
  const labels = all.filter(node => node.type === 'Text').map(node => node.props.children);
  const amountCell = all.find(node => node.type === 'Pressable');

  assert.equal(labels.includes('WTD Target'), false);
  assert.ok(labels.includes('SIP Reported'));
  assert.ok(labels.includes('Business Reported'));
  assert.ok(labels.includes('SIP Target'));
  assert.ok(labels.includes('Lumpsum Target'));
  assert.ok(labels.includes('₹5,30,000'));
  assert.ok(labels.includes('₹1,35,000'));
  assert.equal(labels.includes('₹6,65,000'), false);
  assert.ok(amountCell.props.accessibilityLabel.includes('SIP reported ₹5,30,000'));
  assert.ok(amountCell.props.accessibilityLabel.includes('Business reported ₹1,35,000'));
});

test('business summary can display API totals without implying a SIP or lumpsum breakdown', () => {
  const all = nodes(exported.BusinessGeneratedSummary({
    model,
    role: 'RELATIONSHIP_MANAGER',
    showBreakdown: false,
  }));
  const periods = all.filter(node => node.type === 'Pressable');
  assert.equal(periods.length, 2);
  assert.ok(periods.every(node => node.props.disabled));
  assert.ok(periods.every(node => !node.props.accessibilityLabel.includes('SIP')));
  assert.ok(periods.every(node => !node.props.accessibilityLabel.includes('Lumpsum')));
  assert.equal(all.some(node => node.type === 'Text' && ['SIP', 'Lumpsum'].includes(node.props.children)), false);
  assert.ok(all.some(node => node.type === 'Text' && node.props.children === '₹0'));
  assert.ok(all.some(node => node.type === 'Text' && node.props.children === '₹88,000'));
});

test('relationship and coordinator summaries can fill the card with WTD only', () => {
  const all = nodes(exported.BusinessGeneratedSummary({
    model,
    role: 'RELATIONSHIP_MANAGER',
    showYearToDate: false,
  }));
  const periods = all.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel?.includes('Open transactions.'));
  assert.equal(periods.length, 1);
  assert.ok(periods[0].props.accessibilityLabel.startsWith('Week till date net business'));
  assert.ok(all.some(node => node.type === 'Text' && node.props.children === '₹0'));
  assert.equal(all.some(node => node.type === 'Text' && node.props.children === '₹88,000'), false);
  assert.equal(all.filter(node => node.type === 'Text' && ['SIP', 'Lumpsum'].includes(node.props.children)).length, 2);

  const amountCell = style(periods[0]);
  assert.equal(amountCell.width, '100%');
  assert.equal(amountCell.flex, 1);
});

test('team business summary displays the sum of RM and SC targets supplied by its model', () => {
  const targets = {
    WTD: { sip: 40000, lumpsum: 700000 },
    YTD: { sip: 1700000, lumpsum: 12500000 },
  };
  const all = nodes(exported.BusinessGeneratedSummary({
    model,
    role: 'RELATIONSHIP_MANAGER',
    targets,
  }));
  const periods = all.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel?.includes('Open transactions.'));

  assert.ok(periods[0].props.accessibilityLabel.includes('SIP target ₹40,000. Lumpsum target ₹7,00,000.'));
  assert.ok(periods[1].props.accessibilityLabel.includes('SIP target ₹17,00,000. Lumpsum target ₹1,25,00,000.'));
});
