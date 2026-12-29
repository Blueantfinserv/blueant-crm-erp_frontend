const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {buildMeetingTrends:build,buildMeetingStatusLeadGroups,periodGrowth,buildMonthlyTrend,getMonthlyTrendRange,buildWeeklyTrend,getWeeklyTrendRange,formatWeeklyTrendLabel}=require('../../meetingTrends.ts');
const now=new Date(2026,11,1,12);
const lead=(id,extra={})=>({leadId:id,leadCode:'L'+id,assignedUserId:7,assignedEmployeeCode:'SM7',leadStatus:'WORK_IN_PROGRESS',...extra});
const meeting=(code,id,date='2026-11-15',extra={})=>({meetingCode:code,leadId:id,leadCode:'L'+id,employeeCode:'SM7',meetingDate:date,verificationStatus:'VERIFIED',meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED',...extra});
const input=(extra={})=>({leads:[],clients:[],meetings:[],conversionHistory:[],employeeCode:'SM7',userId:7,...extra});

test('30-calendar-day status groups distinct leads as two-or-more, one, or zero with the full eligible denominator',()=>{
 const leads=[lead(1),lead(1),lead(2),lead(3),lead(4),lead(5,{leadStatus:'REMOVED'}),lead(6,{assignedUserId:8,assignedEmployeeCode:'OTHER'})];
 const meetings=[meeting('A',1),meeting('A',1),meeting('B',1),meeting('C',2),meeting('D',4),meeting('E',4),meeting('F',4),meeting('G',5),meeting('H',6,'2026-11-15',{employeeCode:'OTHER'})];
 const result=build(input({leads,meetings}),now);
 assert.deepEqual(result.status,{total:4,twice:2,once:1,notMet:1,visitedNotMet:0});
 assert.equal(result.status.twice/result.status.total*100,50);
 const groups=buildMeetingStatusLeadGroups({leads,meetings,employeeCode:'SM7',userId:7},now);
 assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([category,records])=>[category,records.map(record=>record.leadId)])),{
  twice:[1,4],once:[2],notMet:[3],visitedNotMet:[],
 });
 assert.equal(groups.twice.length,result.status.twice);
 assert.equal(groups.once.length,result.status.once);
 assert.equal(groups.notMet.length,result.status.notMet);
});

test('last 30 days includes boundaries and separates verified not-conducted visits from met leads',()=>{
 const meetings=[meeting('A',1,'2026-11-02'),meeting('B',2,'2026-12-01'),meeting('OLD',3,'2026-11-01'),meeting('FUTURE',3,'2026-12-02'),meeting('CANCEL',3,'2026-11-15',{meetingStatus:'CANCELLED'}),meeting('NO',3,'2026-11-15',{meetingConducted:'NOT_CONDUCTED'}),meeting('REJECTED',3,'2026-11-15',{verificationStatus:'REJECTED',verifiedBy:'PC'}),meeting('INVALID',3,'2026-11-31')];
 const result=build(input({leads:[lead(1),lead(2),lead(3)],meetings}),now);
 assert.deepEqual(result.status,{total:3,twice:0,once:2,notMet:0,visitedNotMet:1});
});

test('Visited but not met counts distinct verified visits, excludes invalid outcomes, and never overlaps met groups',()=>{
 const leads=Array.from({length:12},(_,i)=>lead(i+1,i===8?{leadStatus:'REMOVED'}:{}));
 const missed=(code,id,date='2026-11-15',extra={})=>meeting(code,id,date,{meetingConducted:'NOT_CONDUCTED',meetingStatus:'NOT_CONDUCTED',...extra});
 const meetings=[missed('A',1,'2026-11-02'),missed('A',1,'2026-11-02'),missed('B',1),
  missed('C',2),meeting('MET',2),missed('OLD',3,'2026-11-01'),missed('FUTURE',4,'2026-12-02'),
  missed('PENDING',5,undefined,{verificationStatus:'PENDING'}),missed('CANCEL',6,undefined,{meetingStatus:'CANCELLED'}),
  missed('NO-SHOW',7,undefined,{meetingStatus:'NO_SHOW'}),missed('CONFLICT',8,undefined,{leadCode:'L1'}),
  missed('REMOVED',9),missed('OTHER',10,undefined,{employeeCode:'OTHER'}),
  missed('STATUS-ONLY',11,undefined,{meetingConducted:undefined}),missed('REJECTED',12,undefined,{verificationStatus:'REJECTED',verifiedBy:'PC'})];
 const result=build(input({leads,meetings}),now);
 const groups=buildMeetingStatusLeadGroups(input({leads,meetings}),now);
 assert.deepEqual(groups.visitedNotMet.map(lead=>lead.leadId),[1,11]);
 assert.deepEqual(groups.once.map(lead=>lead.leadId),[2]);
 assert.equal(result.status.visitedNotMet,2);assert.equal(result.status.notMet,8);
 assert.equal(result.status.twice+result.status.once+result.status.notMet+result.status.visitedNotMet,result.status.total);
 const all=Object.values(groups).flat().map(lead=>lead.leadId);assert.equal(new Set(all).size,all.length);
});

test('stable lead IDs/codes isolate shared mobile/name records and reject conflicting identity',()=>{
 const result=build(input({leads:[lead(1,{mobileNumber:'999',clientName:'Same'}),lead(2,{mobileNumber:'999',clientName:'Same'})],meetings:[meeting('A',1),meeting('B',1,'2026-11-15',{leadCode:'L2'}),meeting('C',undefined,'2026-11-15',{leadCode:undefined,mobileNumber:'999'})]}),now);
 assert.deepEqual(result.status,{total:2,twice:0,once:1,notMet:1,visitedNotMet:0});
});

test('completed and removed leads are excluded from SM actionable lead status totals',()=>{
 const leads=[
  lead(1),lead(2,{leadStatus:'CONVERTED'}),lead(3,{leadStatus:'CONVERTED_CLIENT'}),
  lead(4,{leadStatus:'ALREADY_CLIENT'}),lead(5,{leadStatus:'REMOVED'}),lead(6,{leadStatus:'NOT_INTERESTED'}),
 ];
 const result=build(input({leads}),now);
 assert.deepEqual(result.status,{total:1,twice:0,once:0,notMet:1,visitedNotMet:0});
});

test('monthly trends use last four completed months and compare their total with the previous four',()=>{
 const dates=['2026-06-01','2026-07-01','2026-08-01','2026-09-01','2026-10-01','2026-10-02','2026-11-01','2026-11-02','2026-11-03','2026-12-01'];
 const clients=dates.map((date,i)=>lead(i,{leadStatus:'CONVERTED',audit:{updatedAt:date},assignmentDate:'2020-01-01'}));
 const meetings=dates.map((date,i)=>meeting('M'+i,i,date));
 const result=build(input({clients:[...clients,clients[0],lead(99,{leadStatus:'CONVERTED',assignedEmployeeCode:'OTHER',assignedUserId:99,audit:{updatedAt:'2026-11-15'}})],meetings:[...meetings,meetings[3]]}),now);
 for(const trend of [result.clients,result.meetings]){
  assert.deepEqual(trend.points.map(point=>point.month),['2026-08','2026-09','2026-10','2026-11']);
  assert.deepEqual(trend.points.map(point=>point.count),[1,1,2,3]);assert.equal(trend.growth,250);
 }
});

test('shared trend helper preserves SM month range and point calculation for team charts',()=>{
 assert.deepEqual(getMonthlyTrendRange(now),{fromDate:'2026-04-01',toDate:'2026-11-30'});
 const trend=buildMonthlyTrend(['2026-04-01','2026-08-01','2026-11-01'],true,now);
 assert.deepEqual(trend.points.map(point=>point.month),['2026-08','2026-09','2026-10','2026-11']);
 assert.deepEqual(trend.points.map(point=>point.count),[1,0,0,1]);
 assert.equal(trend.growth,100);
});

test('weekly trends use the last 52 Monday-based weeks and label the week within its month',()=>{
 const weekNow=new Date(2026,11,16,12);
 assert.deepEqual(getWeeklyTrendRange(weekNow),{fromDate:'2025-12-22',toDate:'2026-12-16'});
 const trend=buildWeeklyTrend(['2026-09-28','2026:12- 15','2026-12-17','2026:02- 30'],true,weekNow);
 assert.equal(trend.points.length,52);
 assert.equal(trend.points[0].month,'2025-12-22');
 assert.equal(trend.points.at(-1).month,'2026-12-14');
 assert.equal(trend.points[8].label,'Feb 3rd week');
 assert.equal(trend.points[40].count,1);
 assert.equal(trend.points[51].count,1);
 assert.equal(trend.growth,null);
 assert.ok(buildWeeklyTrend([],false,weekNow).points.every(point=>point.count===null));
});
test('weekly trend display labels use the same month-week ordinal as SM-TL',()=>{
 assert.equal(formatWeeklyTrendLabel('2026-01-12'),'Jan 3rd week');
 assert.equal(formatWeeklyTrendLabel('2026-02-23'),'Feb 4th week');
});

test('client conversions reuse the existing stable conversion history instead of assignment dates',()=>{
 const result=build(input({clients:[lead(1,{leadStatus:'CONVERTED',assignmentDate:'2026-09-01',audit:{updatedAt:'2026-10-01'}})],conversionHistory:[meeting('CONVERT',1,'2026-11-01',{leadStatus:'CONVERTED_CLIENT'})]}),now);
 assert.deepEqual(result.clients.points.map(point=>point.count),[0,0,0,1]);
});

test('year rollover, leap day and zero/negative growth are handled safely',()=>{
 assert.deepEqual(build(input(),new Date(2027,0,1)).clients.points.map(point=>point.month),['2026-09','2026-10','2026-11','2026-12']);
 assert.deepEqual(build(input(),new Date(2024,2,1)).meetings.points.map(point=>point.month),['2023-11','2023-12','2024-01','2024-02']);
 assert.equal(periodGrowth(0,0),0);assert.equal(periodGrowth(4,0),null);assert.equal(periodGrowth(2,4),-50);
});

test('missing authenticated scope or incomplete reads never expose fabricated zero counts',()=>{
 const unknown=build(input({employeeCode:undefined}),now);
 assert.equal(unknown.status.total,null);assert.ok(unknown.meetings.points.every(point=>point.count===null));
 const loading=build(input({leadsReady:false,meetingsReady:false,clientsReady:false}),now);
 assert.equal(loading.status.notMet,null);assert.ok(loading.clients.points.every(point=>point.count===null));
 const empty=build(input(),now);assert.equal(empty.status.total,0);assert.equal(empty.status.notMet,0);
});
