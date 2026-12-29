const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const exported = {};
new Function('exports', ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, 'businessGenerated.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exported);
const { businessEntries, summarizeBusiness, summarizeNetBusiness, businessPeriodDates, buildBusinessGeneratedReport, businessYearlyTrend } = exported;
const row = (meetingCode, date, extra = {}) => ({ meetingCode, meetingDate: date,
  assignedEmployeeCode: 'RM1', verificationStatus: 'VERIFIED', businessGenerated: 'YES',
  clientCode: meetingCode, businessItems: [{ businessType: 'SIP STP Start', amount: 100 }], ...extra });

test('only verified YES records owned by the logged-in employee up to today qualify', () => {
  const records = [row('before', '2026-11-27'), row('start', '2026-11-28'), row('today', '2026-12-02'),
    row('future', '2026-12-03'), row('other', '2026-12-01', { assignedEmployeeCode: 'SC1' }),
    row('pending', '2026-12-01', { verificationStatus: 'PENDING', verifiedByPc: true }),
    row('no', '2026-12-01', { businessGenerated: 'NO' }), row('not-conducted', '2026-12-01', { meetingConducted: 'NOT_CONDUCTED' })];
  assert.deepEqual(businessEntries(records, 'RM1', '2026-12-02').map(entry => entry.meetingCode), ['start', 'today']);
  assert.equal(businessEntries(records, '', '2026-12-02').length, 0);
});
test('only the five requested categories contribute their dedicated amounts, never the aggregate', () => {
  const records = [row('A', '2026-12-01', { investmentAmount: 999999, businessItems: [
    { businessType: 'SIP_STP_START', amount: 500 }, { businessType: 'Lumpsum Switch / Change', amount: 12000 },
    { businessType: 'Change of Broker', amount: 3500 }, { businessType: 'Redeem', amount: 9999 },
    { businessType: 'SIP STP Stop', amount: 9999 }, { businessType: 'Insurance', amount: 9999 },
  ] })];
  assert.deepEqual(summarizeBusiness(businessEntries(records, 'RM1', '2026-12-02')).map(item => item.amount), [500, 12000, 3500, -9999, -9999]);
});
test('SIP/STP Stop and Redeem are deductions from net business', () => {
  const records = [row('A', '2026-12-01', { businessItems: [
    { businessType: 'SIP STP Start', amount: 100 },
    { businessType: 'Lumpsum', amount: 1000 },
    { businessType: 'Change of Broker', amount: 10000 },
    { businessType: 'SIP / STP Stop', amount: 100 },
    { businessType: 'Redeem', amount: -1000 },
  ] })];
  const summary = summarizeBusiness(businessEntries(records, 'RM1', '2026-12-02'));
  assert.deepEqual(summary.map(item => item.amount), [100, 1000, 10000, -100, -1000]);
  assert.equal(summary.reduce((total, item) => total + item.amount, 0), 10000);
  assert.deepEqual(summarizeNetBusiness(businessEntries(records, 'RM1', '2026-12-02')), { amount: 10000, complete: true });
});
test('repeated meeting records use the latest copy without double counting', () => {
  const records = [row('A', '2026-12-01'), row('A', '2026-12-01', { businessItems: [{ businessType: 'SIP STP Start', amount: 250 }] })];
  const summary = summarizeBusiness(businessEntries(records, 'RM1', '2026-12-02'));
  assert.equal(summary[0].amount, 250); assert.equal(summary[0].transactions, 1);
});
test('missing and legacy category-only amounts remain unknown and zero is valid', () => {
  const records = [row('A', '2026-12-01', { businessItems: [{ businessType: 'SIP STP Start', amount: null }], businessTypes: ['SIP STP Start', 'Change of Broker'] }),
    row('B', '2026-12-01', { businessItems: [{ businessType: 'SIP STP Start', amount: 0 }] })];
  const summary = summarizeBusiness(businessEntries(records, 'RM1', '2026-12-02'));
  assert.equal(summary[0].transactions, 2); assert.equal(summary[0].missingAmounts, 1);
  assert.equal(summary[2].missingAmounts, 1);
  assert.equal(summarizeNetBusiness(businessEntries(records, 'RM1', '2026-12-02')).complete, false);
});
test('WTD and YTD exclude all dates before 28 November 2026', () => {
  assert.deepEqual(businessPeriodDates('WTD', new Date(2026, 11, 12)), [
    '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12',
  ]);
  const ytd = businessPeriodDates('YTD', new Date(2026, 11, 12));
  assert.deepEqual([ytd[0], ytd[ytd.length - 1]], ['2026-11-28', '2026-12-12']);
  assert.deepEqual(businessPeriodDates('YTD', new Date(2026, 10, 27)), []);
});
test('daily chart sums match summary totals and amounts sum in paise', () => {
  const entries = businessEntries([row('A', '2026-12-01', { businessItems: [{ businessType: 'SIP STP Start', amount: 0.1 }] }),
    row('B', '2026-12-02', { businessItems: [{ businessType: 'SIP STP Start', amount: 0.2 }] })], 'RM1', '2026-12-02');
  const total = summarizeBusiness(entries)[0].amount;
  assert.equal(total, 0.3);
  const ytd = new Set(businessPeriodDates('YTD', new Date(2026, 11, 2)));
  const yearToDate = summarizeBusiness(entries.filter(entry => ytd.has(entry.date)))[0].amount;
  assert.equal(Math.round(yearToDate * 100) / 100, total);
});

test('business and SIP trends calculate independent net amounts without subtracting deductions twice', () => {
 const summary = summarizeBusiness(businessEntries([row('net', '2026-12-01', {businessItems: [
  {businessType:'SIP STP Start',amount:123000}, {businessType:'SIP STP Stop',amount:35000},
  {businessType:'Lumpsum',amount:100000}, {businessType:'Change of Broker',amount:40000},
  {businessType:'Redeem',amount:50000},
 ]})], 'RM1', '2026-12-03'));
 assert.equal(exported.netTrendAmount(summary,'business'),90000);
 assert.equal(exported.netTrendAmount(summary,'sip'),88000);
 const deductions = summarizeBusiness(businessEntries([row('deductions','2026-12-01',{businessItems:[
  {businessType:'Redeem',amount:1000},{businessType:'SIP STP Stop',amount:500},
 ]})],'RM1','2026-12-03'));
 assert.equal(exported.netTrendAmount(deductions,'business'),-1000);
 assert.equal(exported.netTrendAmount(deductions,'sip'),-500);
 assert.equal(exported.netTrendAmount(summarizeBusiness([]),'business'),0);
 assert.equal(exported.netTrendAmount(summarizeBusiness([]),'sip'),0);
});
test('missing relevant amounts stay unavailable without blocking the other trend', () => {
 const summary=summarizeBusiness(businessEntries([row('unknown','2026-12-01',{businessItems:[
  {businessType:'Redeem'},{businessType:'SIP STP Start',amount:500},
 ]})],'RM1','2026-12-03'));
 assert.equal(exported.netTrendAmount(summary,'business'),null);
 assert.equal(exported.netTrendAmount(summary,'sip'),500);
});
test('shared business report and annual SIP/business series use the same normalized entries', () => {
 const entries = businessEntries([
  row('nov','2026-11-30',{assignedEmployeeCode:'RM1',businessItems:[
   {businessType:'SIP STP Start',amount:1000},{businessType:'Lumpsum',amount:2000},
  ]}),
  row('dec','2026-12-21',{assignedEmployeeCode:'RM1',businessItems:[
   {businessType:'SIP STP Start',amount:3000},{businessType:'Lumpsum',amount:4000},
   {businessType:'SIP STP Stop',amount:500},
  ]}),
 ],'RM1','2026-12-24');
 const report = buildBusinessGeneratedReport(entries,'2026-12-24');
 assert.equal(report.periods.find(item=>item.period==='WTD').amount,6500);
 assert.equal(report.periods.find(item=>item.period==='YTD').amount,9500);
 const sip = businessYearlyTrend(entries,2026,'sip','2026-12-24');
 const business = businessYearlyTrend(entries,2026,'business','2026-12-24');
 assert.ok(sip.slice(0,10).every(point=>point.amount===null));
 assert.deepEqual(sip.slice(10).map(point=>point.amount),[1000,2500]);
 assert.deepEqual(business.slice(10).map(point=>point.amount),[2000,4000]);
 assert.ok(businessYearlyTrend(entries,2027,'business','2026-12-24').every(point=>point.amount===null));
});
