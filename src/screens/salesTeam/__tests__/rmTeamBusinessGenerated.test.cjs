const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const { buildRmTeamBusinessGenerated } = loadTs('src/screens/salesTeam/rmTeamBusinessGenerated.ts');
const retry = () => {};
const entry = (id, category, amount) => ({
  id,
  date: '2026-11-28',
  category,
  amount,
  client: id,
  clientCode: id,
  meetingCode: id.split(':')[0],
});

test('RM-TL merges reportee business entries with the shared net formulas and annual trends', () => {
  const rmEntries = [
    entry('RM-M1:0', 'sip', 100),
    entry('RM-M1:1', 'lumpsum', 100),
    entry('RM-M1:2', 'broker', 50),
    entry('RM-M1:3', 'sipStop', -20),
    entry('RM-M1:4', 'redeem', -10),
  ];
  const scEntries = [
    entry('SC-M1:0', 'sip', 50),
    entry('SC-M1:1', 'lumpsum', 30),
    entry('SC-M1:2', 'broker', 20),
    entry('SC-M1:3', 'sipStop', -5),
    entry('SC-M1:4', 'redeem', -5),
  ];
  const model = buildRmTeamBusinessGenerated([
    { role: 'RELATIONSHIP_MANAGER', entries: rmEntries },
    { role: 'SALES_COORDINATOR', entries: scEntries },
  ], true, false, null, retry, '2026-11-28');

  assert.equal(model.ready, true);
  assert.deepEqual(model.periods.map(({ period, amount, complete }) => ({ period, amount, complete })), [
    { period: 'WTD', amount: 310, complete: true },
    { period: 'YTD', amount: 310, complete: true },
  ]);
  assert.equal(model.sipMonthlyTrend[10].amount, 125);
  assert.equal(model.monthlyTrend[10].amount, 185);
  assert.equal(model.sipMonthlyTrend[11].amount, null);
  assert.deepEqual(model.targets, {
    WTD: { sip: 40000, lumpsum: 700000 },
    YTD: { sip: 1700000, lumpsum: 12500000 },
  });
});

test('duplicate meeting items are counted once and missing amounts remain incomplete', () => {
  const duplicate = entry('M1:0', 'lumpsum', 100);
  const incomplete = { ...entry('M2:0', 'redeem', null), amount: null };
  const model = buildRmTeamBusinessGenerated([
    { role: 'RELATIONSHIP_MANAGER', entries: [duplicate, incomplete] },
    { role: 'SALES_COORDINATOR', entries: [duplicate] },
  ], true, false, null, retry, '2026-11-28');

  assert.equal(model.entries.length, 2);
  assert.equal(model.periods.find(period => period.period === 'WTD').amount, 100);
  assert.equal(model.periods.find(period => period.period === 'WTD').complete, false);
  assert.equal(model.sipMonthlyTrend[10].amount, 0);
  assert.equal(model.monthlyTrend[10].amount, null);
});

test('loading and failures stay explicit instead of becoming successful zero totals', () => {
  const loading = buildRmTeamBusinessGenerated([], false, true, null, retry, '2026-11-28');
  assert.equal(loading.ready, false);
  assert.equal(loading.periods[0].complete, true);

  const failed = buildRmTeamBusinessGenerated([], false, false, 'Business data unavailable.', retry, '2026-11-28');
  assert.equal(failed.ready, false);
  assert.equal(failed.error, 'Business data unavailable.');
});
