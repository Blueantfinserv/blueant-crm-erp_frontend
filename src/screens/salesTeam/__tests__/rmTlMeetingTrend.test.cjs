const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('./loadTs.cjs');
const {rmTlMeetingTrend}=loadTs('src/screens/salesTeam/rmTlMeetingTrend.ts');
const data=()=>({meetingConductedTrendMonthly:Array.from({length:12},(_,i)=>({month:`2026-${String(i+1).padStart(2,'0')}`,distinctClientMeetings:i,distinctLeadMeetings:500,distinctCombinedMeetings:500+i}))});
test('annual client meeting trend uses distinct client counts instead of combined or lead counts',()=>{
 const result=rmTlMeetingTrend(data(),'2026-12-28',null);
 assert.equal(result.error,undefined);assert.equal(result.trend.points.length,12);
 assert.deepEqual(result.trend.points.map(point=>point.count),Array.from({length:12},(_,i)=>i));
});
test('future months stay unavailable even when the server supplies a count',()=>{
 const result=rmTlMeetingTrend(data(),'2026-05-01',null);
 assert.equal(result.error,undefined);assert.equal(result.trend.points[4].count,4);assert.ok(result.trend.points.slice(5).every(point=>point.count===null));
});
test('missing, duplicate, and negative counts produce an explicit incomplete response error',()=>{
 for(const mutate of [rows=>rows.pop(),rows=>rows.push(rows[0]),rows=>delete rows[0].distinctClientMeetings,rows=>rows[0].distinctClientMeetings=-1]){
  const input=data();mutate(input.meetingConductedTrendMonthly);assert.match(rmTlMeetingTrend(input,'2026-12-28',null).error,/incomplete/);
 }
});
test('server error clears the graph rather than showing valid-looking zero totals',()=>{
 const result=rmTlMeetingTrend(data(),'2026-12-28','HTTP 500');assert.equal(result.error,'HTTP 500');assert.ok(result.trend.points.every(point=>point.count===null));
});
