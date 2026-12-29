const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('./loadTs.cjs');
const members=[
 {employeeId:1,employeeCode:'RM1',roleCode:'RELATIONSHIP_MANAGER',clientMetrics:{convertedStatusLeads:2}},
 {employeeId:2,employeeCode:'SC2',roleCode:'SALES_COORDINATOR',clientMetrics:{convertedStatusLeads:1}},
];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function harness(){
 const states=[],effects=[],requests=[],unwanted=[];let cursor=0;
 const {useRmTeamTotals}=loadTs('src/screens/salesTeam/useRmTeamTotals.ts',{
  react:{useState:initial=>{const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],value=>states[i]=typeof value==='function'?value(states[i]):value]},useEffect:effect=>effects.push(effect)},
  'src/api/meeting.ts':{meetingApi:{getRmTlDashboardSummary:(filter,signal)=>new Promise((resolve,reject)=>requests.push({filter,signal,resolve,reject})),getRmTlProspects:()=>unwanted.push('prospects'),getRmTlWeeklyMeetingProspects:()=>unwanted.push('weekly')}},
  'src/services/SecureStorageService.ts':{SecureStorageService:{getSessionScope:()=> 'test-session',subscribeSessionChanges:()=>()=>{}}},
  'src/screens/salesTeam/taskSelectors.ts':{teamCalendarDate:()=> '2026-12-26'},
 });
 return {
  effects,requests,unwanted,
  render:(id,enabled=true,loading=false,error=null)=>{cursor=0;return useRmTeamTotals(86,members,id,enabled,loading,error)},
  remount:()=>{states.length=0;effects.length=0;},
 };
}
test('summary requests fill recency cards and converted leads are summed from the roster',async()=>{
 const h=harness();h.render();const stop=h.effects[0]();
 assert.deepEqual(h.requests.map(request=>request.filter),[
  {rmEmployeeIds:[1],scEmployeeIds:[2],fromDate:'2026-01-01',toDate:'2026-12-26',notMetWeeks:8},
  {rmEmployeeIds:[1],scEmployeeIds:[2],fromDate:'2026-01-01',toDate:'2026-12-26',notMetWeeks:12},
 ]);
  assert.equal(h.requests.length,2);
 h.requests[0].resolve({data:{executiveSummary:{totalClients:1275,totalLeads:2,crmAssignedClients:999},combinedTeamClientMetrics:{contactRecency:{notMetWeeks:8,clientsNotMet:113,clientsMetLastWeek:31},completedClientMeetingsToday:0,completedClientMeetingsThisWeek:5,completedClientMeetingsThisMonth:8}}});
 h.requests[1].resolve({data:{combinedTeamClientMetrics:{contactRecency:{notMetWeeks:12,clientsNotMet:49}}}});await settle();
 const result=h.render();assert.equal(result.clients.value,1275);assert.equal(result.prospects.value,2);assert.equal(result.meetings.today.value,0);
 assert.equal(result.loading,false);assert.equal(h.requests.length,2);assert.deepEqual(h.unwanted,[]);
 assert.equal(result.notMet8w.value,113);assert.equal(result.notMet12w.value,49);assert.equal(result.metLastWeek.value,31);
 assert.equal(result.convertedStatusLeads.value,3);
 assert.equal(result.otherClients.value,undefined);stop();
});
test('cached RM-TL dashboard cards and summary are shown immediately without refetching on return',async()=>{
 const h=harness();h.render();h.effects[0]();
 h.requests[0].resolve({data:{executiveSummary:{totalClients:1275,totalLeads:34},teamMetrics:{conversions:{thisWeek:8}},combinedTeamClientMetrics:{contactRecency:{clientsNotMet:113,clientsMetLastWeek:31},completedClientMeetingsToday:3,completedClientMeetingsThisWeek:14,completedClientMeetingsThisMonth:57}}});
 h.requests[1].resolve({data:{combinedTeamClientMetrics:{contactRecency:{clientsNotMet:49}}}});await settle();
 const original=h.render();assert.equal(original.loading,false);assert.equal(original.clients.value,1275);
 h.remount();const returned=h.render();
 assert.equal(returned.loading,false);assert.equal(returned.clients.value,1275);assert.equal(returned.prospects.value,34);
 assert.equal(returned.notMet8w.value,113);assert.equal(returned.notMet12w.value,49);assert.equal(returned.metLastWeek.value,31);
 assert.equal(returned.summary.teamMetrics.conversions.thisWeek,8);
 assert.equal(returned.convertedStatusLeads.value,3);
 h.effects[0]();assert.equal(h.requests.length,2);
});
test('selected RM/SC uses its correct filter and old responses cannot replace new scope counts',async()=>{
 const h=harness();h.render(1);const stop=h.effects[0]();assert.equal(h.requests[0].filter.rmEmployeeId,1);stop();
 h.render(2);const stop2=h.effects.at(-1)();assert.equal(h.requests[2].filter.scEmployeeId,2);
 h.requests[2].resolve({data:{executiveSummary:{totalClients:20,totalLeads:0}}});
 h.requests[3].resolve({data:{combinedTeamClientMetrics:{contactRecency:{clientsNotMet:6}}}});await settle();
 h.requests[0].resolve({data:{executiveSummary:{totalClients:999,totalLeads:999}}});
 h.requests[1].resolve({data:{combinedTeamClientMetrics:{contactRecency:{clientsNotMet:999}}}});await settle();
 assert.equal(h.render(1).convertedStatusLeads.value,2);
 assert.equal(h.render(2).clients.value,20);assert.equal(h.render(2).prospects.value,0);assert.equal(h.render(2).notMet12w.value,6);assert.equal(h.render(2).convertedStatusLeads.value,1);stop2();
});
test('missing counts are errors rather than false zero or current-page counts',async()=>{
 const h=harness();h.render();h.effects[0]();h.requests[0].resolve({data:{executiveSummary:{totalClients:0}}});h.requests[1].resolve({data:{combinedTeamClientMetrics:{contactRecency:{clientsNotMet:-1}}}});await settle();
 assert.equal(h.render().clients.value,0);assert.match(h.render().prospects.error,/missing the total prospect count/);
 assert.match(h.render().notMet8w.error,/missing the 8-week not-met client count/);assert.match(h.render().notMet12w.error,/missing the 12-week not-met client count/);
 assert.match(h.render().metLastWeek.error,/missing the client count met last week/);
});
test('disabled/loading/error rosters never request unauthorized broad scopes',async()=>{
 for(const [enabled,loading,error] of [[false,false,null],[true,true,null],[true,false,'Team unavailable']]){
  const h=harness();h.render(undefined,enabled,loading,error);h.effects[0]();await settle();assert.equal(h.requests.length,0);
  if(error)assert.match(h.render(undefined,enabled,loading,error).clients.error,/Team unavailable/);
 }
});
test('backend failures are explicit and manual retry requests a fresh shared summary',async()=>{
 const h=harness();h.render();const stop=h.effects[0]();h.requests[0].reject(new Error('Access Denied'));h.requests[1].reject(new Error('Access Denied'));await settle();
 assert.equal(h.render().clients.error,'Access Denied');assert.equal(h.render().prospects.error,'Access Denied');assert.equal(h.render().notMet12w.error,'Access Denied');stop();
 h.render().retry();h.render();h.effects.at(-1)();assert.equal(h.requests.length,4);
 h.requests[2].resolve({data:{executiveSummary:{totalClients:1,totalLeads:1},combinedTeamClientMetrics:{contactRecency:{clientsNotMet:4}}}});
 h.requests[3].resolve({data:{combinedTeamClientMetrics:{contactRecency:{clientsNotMet:2}}}});await settle();assert.equal(h.render().clients.value,1);assert.equal(h.render().notMet12w.value,2);
});
test('filter helper differentiates RM and SC and rejects unknown selections',()=>{
 const {rmTeamMemberFilter}=loadTs('src/screens/salesTeam/rmTeamTotals.ts');
 assert.deepEqual(rmTeamMemberFilter(members,1),{rmEmployeeId:1});assert.deepEqual(rmTeamMemberFilter(members,2),{scEmployeeId:2});assert.throws(()=>rmTeamMemberFilter(members,99),/unavailable/);
});
test('converted-status total sums reportees and rejects missing or invalid member data',()=>{
 const {rmTlConvertedStatusTotal}=loadTs('src/screens/salesTeam/rmTeamTotals.ts');
 assert.deepEqual(rmTlConvertedStatusTotal(members),{value:3,error:null});
 assert.deepEqual(rmTlConvertedStatusTotal(members,2),{value:1,error:null});
 const suppliedReportees=[
  {employeeId:10,clientMetrics:{convertedStatusLeads:1}},
  {employeeId:11,clientMetrics:{convertedStatusLeads:1}},
  {employeeId:12,clientMetrics:{convertedStatusLeads:2}},
  {employeeId:13,clientMetrics:{convertedStatusLeads:0}},
 ];
 assert.deepEqual(rmTlConvertedStatusTotal(suppliedReportees),{value:4,error:null});
 assert.deepEqual(rmTlConvertedStatusTotal(suppliedReportees,11),{value:1,error:null});
 assert.match(rmTlConvertedStatusTotal([{employeeId:1}],undefined).error,/missing the converted-status lead count/);
 assert.match(rmTlConvertedStatusTotal(members,99).error,/Selected team member is unavailable/);
 assert.match(rmTlConvertedStatusTotal([{clientMetrics:{convertedStatusLeads:-1}}]).error,/missing the converted-status lead count/);
});
