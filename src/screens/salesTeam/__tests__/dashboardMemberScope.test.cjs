const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadTs} = require('./loadTs.cjs');
const {scopeDashboardRecords} = loadTs('src/screens/salesTeam/dashboardMemberScope.ts');
const {getTeamMeetingPerformance} = loadTs('src/screens/salesTeam/teamMeetingPerformance.ts');
const {buildTeamWeeklyTrends} = loadTs('src/screens/salesTeam/teamTrendSelectors.ts');
const members=[{employeeId:10,employeeCode:'SM-A'},{employeeId:20,employeeCode:'SM-B'}];
test('dashboard selection scopes prospects, historical meetings and clients by ID or code',()=>{
 const prospects=[{leadId:1,assignedSalesPersonId:10},{leadId:2,assignedSalesPersonId:20},{leadId:3,assignedEmployeeCode:' SM-A '}];
 const meetings=[
  {leadId:1,meetingCode:'A',assignedEmployeeId:10,meetingDate:'2026-12-16',meetingNumber:1,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
  {leadId:2,meetingCode:'B',employeeCode:'SM-B',meetingDate:'2026-12-16',meetingNumber:1,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
  {leadId:99,meetingCode:'HISTORY',employeeCode:'SM-A',meetingDate:'2026-12-15',meetingNumber:1,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
 ];
 const clients=[{leadId:4,assignedSalesPersonId:10,leadStatus:'CONVERTED',clientCreatedDate:'2026-12-16'},{leadId:5,assignedSalesPersonId:20,leadStatus:'CONVERTED',clientCreatedDate:'2026-12-16'}];
 const scoped=scopeDashboardRecords(prospects,meetings,clients,members,10);
 assert.deepEqual(scoped.prospects.map(x=>x.leadId),[1,3]);
 assert.deepEqual(scoped.meetings.map(x=>x.meetingCode),['A','HISTORY']);
 assert.deepEqual(scoped.clients.map(x=>x.leadId),[4]);
 const performance=getTeamMeetingPerformance(scoped.meetings,scoped.prospects);
 assert.equal(performance.totalMeetingCount,2);
 assert.equal(performance.meetingsByCount[0].length,2);
 const trends=buildTeamWeeklyTrends(scoped.meetings,scoped.clients,new Date(2026,11,16,12));
 assert.equal(trends.meetings.points.reduce((n,x)=>n+x.count,0),2);
 assert.equal(trends.clients.points.reduce((n,x)=>n+x.count,0),1);
 const all=scopeDashboardRecords(prospects,meetings,clients,members);
 assert.equal(all.prospects,prospects);assert.equal(all.meetings,meetings);assert.equal(all.clients,clients);
});
test('missing roster and loading sources never expose unfiltered totals for a selected SM',()=>{
 assert.deepEqual(scopeDashboardRecords([],[],[],[],10),{prospects:null,meetings:null,clients:null});
 assert.deepEqual(scopeDashboardRecords(null,null,null,members,10),{prospects:null,meetings:null,clients:null});
 const scope=scopeDashboardRecords([{leadId:1,assignedSalesPersonId:20,assignedEmployeeCode:'SM-A'}],[],[],members,10);
 assert.equal(scope.prospects.length,0);
});
