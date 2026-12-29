const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('./loadTs.cjs');
const {calendarYearWeeks,buildRmTlWeeklyTrends}=loadTs('src/screens/salesTeam/rmTlWeeklyTrends.ts');
const metric=amount=>({amount,missingAmountCount:0,isComplete:true,amountsComplete:true});
const data=()=>({fromDate:'2026-01-01',toDate:'2026-12-31',granularity:'WEEKLY',buckets:calendarYearWeeks(2026).map(week=>({...week,
 convertedLeads:{count:2},clientCreated:{count:999},meetingsConducted:{clientMeetingsConducted:3,combinedMeetingsConducted:40},
 sipStart:metric(1250.50),sipStop:metric(250),lumpsum:metric(5000),changeOfBroker:metric(1000),redeem:metric(750),
}))});
test('calendar-year weeks cover every day exactly once, including partial January and December weeks',()=>{
 for(const year of [2024,2025,2026,2027,2028]){
  const weeks=calendarYearWeeks(year);
  assert.equal(weeks[0].startDate,`${year}-01-01`);assert.equal(weeks.at(-1).endDate,`${year}-12-31`);
  for(let i=0;i<weeks.length;i++){
   const days=(Date.parse(weeks[i].endDate)-Date.parse(weeks[i].startDate))/86400000+1;
   assert.ok(days>=1&&days<=7);
   if(i) assert.equal(Date.parse(weeks[i].startDate)-Date.parse(weeks[i-1].endDate),86400000);
  }
 }
 assert.equal(calendarYearWeeks(2026).length,53);
 assert.deepEqual(calendarYearWeeks(2026)[0],{startDate:'2026-01-01',endDate:'2026-01-04',label:'Week 1'});
});
test('all four series read weekly buckets, preserving existing conversion/client-meeting and net-amount definitions',()=>{
 const result=buildRmTlWeeklyTrends(data(),'2026-12-31');
 for(const key of ['clients','meetings','sip','business']) assert.equal(result[key].points.length,53);
 assert.equal(result.clients.points[0].count,2);assert.equal(result.meetings.points[0].count,3);
 assert.equal(result.sip.points[0].count,1000.5);assert.equal(result.business.points[0].count,5250);
 assert.ok(Object.values(result.warnings).every(value=>value===undefined));
});
test('future weeks, missing buckets and duplicate buckets stay null without reusing monthly totals',()=>{
 const input=data();input.buckets[0].convertedLeads.count=0;input.buckets.splice(1,1);
 input.buckets.push({...input.buckets[1]});
 const result=buildRmTlWeeklyTrends(input,'2026-02-01');
 assert.equal(result.clients.points[0].count,0);
 assert.equal(result.clients.points[1].count,null);assert.equal(result.clients.points[2].count,null);
 assert.ok(result.clients.points.filter(point=>point.startDate>'2026-02-01').every(point=>point.count===null));
 assert.ok(result.warnings.clients);
});
test('missing amounts leave gaps while unverified numeric amounts and negative nets are retained',()=>{
 const input=data();input.buckets[0].sipStop=metric(2000);input.buckets[1].sipStart=metric(null);
 input.buckets[2].lumpsum={...metric(0),isComplete:false,dataStatus:'HISTORICAL_COVERAGE_UNVERIFIED'};
 const result=buildRmTlWeeklyTrends(input,'2026-12-31');
 assert.equal(result.sip.points[0].count,-749.5);assert.equal(result.sip.points[1].count,null);
 assert.equal(result.business.points[2].count,250);assert.equal(result.warnings.sip,undefined);assert.equal(result.warnings.business,undefined);
});
test('calendar boundary buckets may span adjacent years and still map to the selected year',()=>{
 const input=data();input.buckets[0].startDate='2025-12-29';input.buckets.at(-1).endDate='2027-01-03';
 const result=buildRmTlWeeklyTrends(input,'2026-12-31');
 assert.equal(result.clients.points[0].count,2);assert.equal(result.clients.points.at(-1).count,2);
 assert.equal(result.warnings.clients,undefined);
});

test('unverified historical coverage alone does not display a warning',()=>{
 const input=data();
 for(const bucket of input.buckets){
  for(const key of ['sipStart','sipStop','lumpsum','changeOfBroker','redeem']){
   bucket[key]={...bucket[key],isComplete:false,amountsComplete:true,historicalCoverageStatus:'UNVERIFIED',dataStatus:'HISTORICAL_COVERAGE_UNVERIFIED'};
  }
 }
 const result=buildRmTlWeeklyTrends(input,'2026-12-31');
 assert.equal(result.sip.points[0].count,1000.5);assert.equal(result.business.points[0].count,5250);
 assert.equal(result.warnings.sip,undefined);assert.equal(result.warnings.business,undefined);
});

test('null amounts remain gaps and post-launch amount incompleteness still warns',()=>{
 const input=data();
 input.buckets[0].sipStop={...metric(null),itemCount:0,isComplete:false,historicalCoverageStatus:'UNVERIFIED'};
 input.buckets[0].redeem={...metric(null),itemCount:0,isComplete:false,historicalCoverageStatus:'UNVERIFIED'};
 const postLaunchWeek=input.buckets.find(bucket=>bucket.startDate==='2026-11-09');
 postLaunchWeek.sipStop={...metric(250),amountsComplete:false,missingAmountCount:1};
 postLaunchWeek.redeem={...metric(250),amountsComplete:false,missingAmountCount:1};
 const result=buildRmTlWeeklyTrends(input,'2026-12-31');
 assert.equal(result.sip.points[0].count,null);assert.equal(result.business.points[0].count,null);
 assert.equal(result.sip.points[input.buckets.indexOf(postLaunchWeek)].count,null);
 assert.ok(result.warnings.sip);
 assert.ok(result.warnings.business);
});
test('weekly labels and dates follow the backend when weeks are anchored on the requested start date',()=>{
 const weeks=calendarYearWeeks(2026,'2026-01-07');
 const result=buildRmTlWeeklyTrends({buckets:weeks.map(week=>({...week,convertedLeads:{count:1}}))},'2026-12-31');
 assert.equal(result.clients.points[0].endDate,'2026-01-07');
 assert.equal(result.clients.points[1].startDate,'2026-01-08');
 assert.equal(result.warnings.clients,undefined);
});

test('supplied December 29 weekly response renders five SIP weeks and two business weeks without treating unknown categories as zero',()=>{
 const observed=[
  ['2026-11-02',40000,null,1000000,15000000,null],
  ['2026-11-09',15000,null,null,null,null],
  ['2026-11-16',77500,null,458000,null,null],
  ['2026-11-23',273500,138500,12455000,null,1990738],
  ['2026-11-30',207000,83000,145000,null,1567000],
  ['2026-12-07',332500,20500,237906,null,80000],
  ['2026-12-14',178000,36000,350000,20000,1200000],
  ['2026-12-21',148500,67500,3470000,3800000,13000],
  ['2026-12-28',2500,null,null,null,20000],
 ];
 const byWeek=new Map(observed.map(([start,...values])=>[start,values]));
 const keys=['sipStart','sipStop','lumpsum','changeOfBroker','redeem'];
 const input={buckets:calendarYearWeeks(2026).map(week=>({...week,...Object.fromEntries(keys.map((key,index)=>[key,{
  amount:byWeek.get(week.startDate)?.[index]??null,missingAmountCount:0,amountsComplete:true,
  historicalCoverageStatus:'UNVERIFIED',dataStatus:'HISTORICAL_COVERAGE_UNVERIFIED',isComplete:false,
 }]))}))};
 const result=buildRmTlWeeklyTrends(input,'2026-12-29');
 assert.deepEqual(result.sip.points.filter(point=>point.count!==null).map(point=>point.count),[135000,124000,312000,142000,81000]);
 assert.deepEqual(result.business.points.filter(point=>point.count!==null).map(point=>point.count),[-830000,7257000]);
 assert.equal(result.sip.points.at(-1).count,null);assert.equal(result.business.points.at(-1).count,null);
 assert.equal(result.warnings.sip,undefined);assert.equal(result.warnings.business,undefined);
});

test('null amounts remain chart gaps and do not warn for pre-launch weeks',()=>{
 const input=data();input.buckets[0].sipStop=metric(null);input.buckets[0].redeem=metric(null);
 const result=buildRmTlWeeklyTrends(input,'2026-02-01');
 for(const key of ['sip','business']) {
  assert.equal(result[key].points[0].count,null);
  assert.ok(result[key].points.filter(point=>point.startDate>'2026-02-01').every(point=>point.count===null));
 }
 assert.equal(result.sip.points[1].count,1000.5);assert.equal(result.business.points[1].count,5250);
 assert.equal(input.buckets[0].sipStop.amount,null);assert.equal(input.buckets[0].redeem.amount,null);
 assert.equal(result.warnings.sip,undefined);assert.equal(result.warnings.business,undefined);
 assert.ok(buildRmTlWeeklyTrends(undefined,'2026-02-01').sip.points.every(point=>point.count===null));
});
