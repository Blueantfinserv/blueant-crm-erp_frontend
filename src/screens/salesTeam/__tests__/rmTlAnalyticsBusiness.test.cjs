const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { rmTlAnalyticsBusiness } = loadTs('src/screens/salesTeam/rmTlAnalyticsBusiness.ts');
const metric = amount => ({ amount, isComplete: true, missingAmountCount: 0 });
const period = () => ({ sipStart: metric(100.15), sipStop: metric(20.10), lumpsum: metric(500), changeOfBroker: metric(30), redeem: metric(10), dataPeriodStarted: true });
test('WTD and YTD apply the five-category net formula in paise', () => {
 const model=rmTlAnalyticsBusiness({businessGenerated:{wtd:period(),ytd:{...period(),redeem:metric(1000)}}},null);
 assert.equal(model.ready,true); assert.equal(model.error,null);
 assert.deepEqual(model.periods.map(item=>item.amount),[600.05,-389.95]);
 assert.deepEqual(model.periods.map(item=>item.actuals),[
  { sip: 80.05, lumpsumAndBroker: 520 },
  { sip: 80.05, lumpsumAndBroker: -470 },
 ]);
 assert.ok(model.periods.every(item=>item.complete));
});
test('partial, missing, and invalid amounts are unavailable instead of complete totals', () => {
 for(const invalid of [undefined,metric(null),{...metric(10),isComplete:false,missingAmountCount:1},metric(-5),metric(NaN)]) {
  const model=rmTlAnalyticsBusiness({businessGenerated:{wtd:{...period(),sipStart:invalid},ytd:period()}},null);
  assert.equal(model.periods[0].complete,false); assert.deepEqual(model.periods[0].actuals,{sip:null,lumpsumAndBroker:null});
  assert.equal(model.periods[1].complete,true); assert.ok(model.error);
 }
});
test('genuine zero is valid, while periods before data coverage are unavailable', () => {
 const zero=Object.fromEntries(['sipStart','sipStop','lumpsum','changeOfBroker','redeem'].map(key=>[key,metric(0)]));
 const model=rmTlAnalyticsBusiness({businessGenerated:{wtd:zero,ytd:{...zero,dataPeriodStarted:false}}},null);
 assert.equal(model.periods[0].amount,0);assert.equal(model.periods[0].complete,true);
 assert.deepEqual(model.periods[0].actuals,{sip:0,lumpsumAndBroker:0});
 assert.equal(model.periods[1].complete,false);assert.deepEqual(model.periods[1].actuals,{sip:null,lumpsumAndBroker:null});
});
test('server errors and missing business response do not produce usable zero totals', () => {
 const failed=rmTlAnalyticsBusiness(undefined,'HTTP 500');assert.equal(failed.ready,false);assert.equal(failed.error,'HTTP 500');
 const missing=rmTlAnalyticsBusiness({},null);assert.equal(missing.ready,false);assert.match(missing.error,/missing/);
});
