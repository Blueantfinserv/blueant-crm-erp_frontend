const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { rmTlSipTrend, rmTlBusinessTrend } = loadTs('src/screens/salesTeam/rmTlBusinessTrends.ts');

const metric = (amount, overrides = {}) => ({ amount, itemCount: 2, missingAmountCount: 0, isComplete: true, ...overrides });
const sipMonth = (value, sipStart = metric(0), sipStop = metric(0), isFuture = false) => ({ month: value, label: value.slice(5), sipStart, sipStop, isFuture });
const businessMonth = (value, lumpsum = metric(0), changeOfBroker = metric(0), redeem = metric(0), isFuture = false) => ({
  month: value, label: value.slice(5), lumpsum, changeOfBroker, redeem, isFuture,
});

test('SIP trend plots one net monthly amount: SIP Start minus SIP Stop', () => {
  const rows = Array.from({ length: 12 }, (_, index) => sipMonth(`2026-${String(index + 1).padStart(2, '0')}`));
  rows[0] = sipMonth('2026-01', metric(1250.505), metric(150.104));
  rows[1] = sipMonth('2026-02', metric(null), metric(0));
  rows[11] = sipMonth('2026-12', metric(500), metric(75));
  const data = rmTlSipTrend({
    sipTrendMonthly: rows,
  }, 2026, '2026-12-29');
  assert.equal(data.trend.points.length, 12);
  assert.equal(data.trend.points[0].count, 1100.41);
  assert.equal(data.trend.points[1].count, null);
  assert.equal(data.trend.points[11].count, 425);
  assert.match(data.incompleteMessage, /missing or incomplete/);
});

test('Business Generated trend plots one net monthly amount: Lumpsum plus broker change minus Redeem', () => {
  const rows = Array.from({ length: 12 }, (_, index) => businessMonth(`2026-${String(index + 1).padStart(2, '0')}`));
  rows[2] = businessMonth('2026-03',
    metric(800), metric(350), metric(125));
  rows[3] = businessMonth('2026-04',
    metric(800, { isComplete: false, missingAmountCount: 2 }), metric(350), metric(125));
  const data = rmTlBusinessTrend({
    businessTrendMonthly: rows,
  }, 2026, '2026-12-29');
  assert.equal(data.trend.points.length, 12);
  assert.equal(data.trend.points[2].count, 1025);
  assert.equal(data.trend.points[3].count, null);
  assert.match(data.incompleteMessage, /missing or incomplete/);
});

test('future values are unavailable even if response contains amounts, and missing months are reported', () => {
  const data = rmTlBusinessTrend({
    businessTrendMonthly: [
      businessMonth('2026-01', metric(10), metric(20), metric(30)),
      businessMonth('2026-11', metric(40), metric(45), metric(47), true),
      businessMonth('2026-12', metric(50), metric(60), metric(70)),
    ],
  }, 2026, '2026-12-29');
  assert.equal(data.trend.points[0].count, 0);
  assert.equal(data.trend.points[10].count, null);
  assert.equal(data.trend.points[11].count, 40);
  assert.match(data.incompleteMessage, /missing or incomplete/);
});
