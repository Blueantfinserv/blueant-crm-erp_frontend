const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('./loadTs.cjs');
const {calendarYearWeeks}=loadTs('src/screens/salesTeam/rmTlWeeklyTrends.ts');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const members=[{employeeId:1,roleCode:'RELATIONSHIP_MANAGER'},{employeeId:2,roleCode:'SALES_COORDINATOR'}];
function harness(){
 const states=[],effects=[],calls=[];let cursor=0;
 const {useRmTlWeeklyTrends}=loadTs('src/screens/salesTeam/useRmTlWeeklyTrends.ts',{
  react:{useState:initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return[states[i],value=>states[i]=typeof value==='function'?value(states[i]):value]},useEffect:fn=>effects.push(fn)},
  'src/api/meeting.ts':{meetingApi:{getRmTlClientAnalytics:(filter,signal)=>new Promise((resolve,reject)=>calls.push({filter,signal,resolve,reject}))}},
  'src/services/SecureStorageService.ts':{SecureStorageService:{getSessionScope:()=> 'session'}},
  'src/screens/salesTeam/taskSelectors.ts':{teamCalendarDate:()=> '2026-12-29'},
 });
 return{effects,calls,render:(selected,loading=false,error=null)=>{cursor=0;return useRmTlWeeklyTrends(86,members,selected,loading,error)}};
}
const response=()=>({fromDate:'2026-01-01',toDate:'2026-12-31',granularity:'WEEKLY',buckets:calendarYearWeeks(2026).map(week=>({...week,convertedLeads:{count:2}}))});
test('one dynamic full-year WEEKLY request provides all trend cards with team filters',async()=>{
 const h=harness();assert.equal(h.render().loading,true);h.effects[0]();
 assert.deepEqual(h.calls[0].filter,{rmEmployeeIds:[1],scEmployeeIds:[2],fromDate:'2026-01-01',toDate:'2026-12-31',granularity:'WEEKLY'});
 h.calls[0].resolve({data:response()});await settle();const result=h.render();
 assert.equal(result.clients.points.length,53);assert.equal(result.clients.points[0].count,2);assert.equal(result.loading,false);
 assert.equal(result.sip.points[0].count,null);assert.equal(result.business.points[0].count,null);
});
test('switching member scope aborts old responses and selects the correct RM or SC',async()=>{
 const h=harness();h.render(1);const stop=h.effects[0]();stop();
 h.render(2);h.effects.at(-1)();assert.equal(h.calls[1].filter.scEmployeeId,2);
 h.calls[1].resolve({data:response()});await settle();h.calls[0].resolve({data:{}});await settle();
 assert.equal(h.render(2).clients.points[0].count,2);assert.equal(h.render(1).clients.points[0].count,null);
});
test('wrong range or monthly responses fail visibly and support retry',async()=>{
 const h=harness();h.render();h.effects[0]();h.calls[0].resolve({data:{...response(),granularity:'MONTHLY'}});await settle();
 const result=h.render();assert.match(result.error,/range or granularity/);assert.ok(result.clients.points.every(point=>point.count===null));
 result.retry();h.render();h.effects.at(-1)();assert.equal(h.calls.length,2);
});
test('loading or failed rosters and unavailable selected members never request analytics',async()=>{
 const h=harness();h.render(undefined,true);h.effects[0]();assert.equal(h.calls.length,0);
 h.render(undefined,false,'Roster failed');h.effects.at(-1)();assert.equal(h.calls.length,0);
 h.render(99);h.effects.at(-1)();await settle();assert.equal(h.calls.length,0);assert.match(h.render(99).error,/unavailable/);
});
