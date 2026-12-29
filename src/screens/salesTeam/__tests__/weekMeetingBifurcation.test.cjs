const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadTs} = require('./loadTs.cjs');
const days = ['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27'];
const members = [{employeeId:1,employeeCode:'RM1',roleCode:'RELATIONSHIP_MANAGER'}, {employeeId:2,employeeCode:'SC2',roleCode:'SALES_COORDINATOR'}];
const client = (id, owner=1, date=days[0]) => ({clientId:id,lastConductedMeetingDate:date,...(owner===1?{currentRmId:1}:{currentScId:2})});
function harness(records, details = {}, total = records.length) {
 const calls=[], detailCalls=[];
 const module=loadTs('src/screens/salesTeam/lastWeekClientBreakdown.ts',{
  'src/api/meeting.ts':{meetingApi:{
   getRmTlClients:async(filter,signal)=>{calls.push(filter);return {data:{content:records.slice(filter.page*100,(filter.page+1)*100),pageNumber:filter.page,totalPages:Math.ceil(records.length/100),totalElements:total}};},
   getRmTlClient360:async(id)=>{detailCalls.push(id);return {data:details[id]};},
  }},
 });
 return {...module,calls,detailCalls,run:(expected=total,selected)=>module.loadLastWeekClientBreakdown(members,days,expected,new AbortController().signal,selected)};
}
test('the same 98 Met last week clients are assigned to exactly 98 cells in total',async()=>{
 const records=Array.from({length:98},(_,i)=>client(i+1,i%2?2:1,days[i%7]));
 const h=harness(records), counts=await h.run(98);
 assert.equal(Object.values(counts).reduce((sum,value)=>sum+value,0),98);
 assert.equal(Object.keys(counts).length,14);
 assert.deepEqual(h.calls,[{contactFilter:'MET_LAST_WEEK',page:0,size:100}]);
 assert.equal(h.detailCalls.length,0);
});
test('complete pagination is required and selected SC uses the same directory scope',async()=>{
 const h=harness(Array.from({length:101},(_,i)=>client(i+1,2,days[i%7])));
 const counts=await h.run(101,2);
 assert.equal(h.calls.length,2);
 assert.ok(h.calls.every(call=>call.contactFilter==='MET_LAST_WEEK'&&call.scId===2&&call.rmId===undefined));
 assert.equal(Object.values(counts).reduce((sum,value)=>sum+value,0),101);
 assert.equal(Object.keys(counts).length,7);
});
test('client met again this week counts once on its latest conducted day LAST week',async()=>{
 const h=harness([client(1,1,'2026-12-29')],{1:{client:{clientId:1},meetings:[
  {meetingDate:days[0],meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'},
  {meetingDate:days[3],meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'},
  {meetingDate:days[4],meetingStatus:'COMPLETED',meetingConducted:'NOT_CONDUCTED'},
  {meetingDate:'2026-12-29',meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'},
 ]}});
 const counts=await h.run();
 assert.equal(counts[`1:${days[3]}`],1);
 assert.equal(counts[`1:${days[0]}`],0);
 assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),1);
});
test('ambiguous RM/SC owner resolves using the client current assignment',async()=>{
 const h=harness([{...client(1),currentScId:2}],{1:{assignment:{currentOwnerEmployeeCode:'SC2'}}});
 const counts=await h.run();assert.equal(counts[`2:${days[0]}`],1);assert.equal(counts[`1:${days[0]}`],0);
});
test('missing identities, details, incomplete lists and mismatched totals never produce invented counts',async()=>{
 await assert.rejects(harness([client(1)]).run(98),/do not match/);
 await assert.rejects(harness([client(1),client(1)]).run(2),/incomplete/);
 await assert.rejects(harness([{lastConductedMeetingDate:days[0]}]).run(),/identity/);
 await assert.rejects(harness([client(1,1,'2026-12-29')]).run(),/details/);
});
test('empty complete list returns zeroes and cancellation stops before requesting data',async()=>{
 const h=harness([]);assert.ok(Object.values(await h.run(0)).every(count=>count===0));
 const controller=new AbortController();controller.abort();
 await assert.rejects(h.loadLastWeekClientBreakdown(members,days,0,controller.signal),/cancelled/);
});
