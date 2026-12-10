const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const selectors={},cycles={};
new Function('exports','require',compile('src/modules/salesManager/dashboard/components/conductedMeetingList.ts'))(selectors,()=>({meetingTitleOrder:()=>1}));
new Function('exports','require',compile('src/screens/dashboard/clientContactCycles.ts'))(cycles,()=>selectors);
const client=(code,extra={})=>({clientCode:code,assignedSalesPersonCode:'RM1',...extra});
const meeting=(code,clientCode,date,extra={})=>({meetingCode:code,clientCode,assignedEmployeeCode:'RM1',meetingDate:date,meetingConducted:'CONDUCTED',...extra});

test('two-month coverage counts repeat physical/phone contacts, unique clients and both kinds of not met',()=>{
 const directory=['A','B','C','D'].map(code=>client(code));
 const records=[meeting('1','A','2026-01-01'),meeting('1','A','2026-01-01'),meeting('2','A','2026-02-28',{meetingMode:'PHONE'}),meeting('3','B','2026-02-03',{meetingConducted:'NOT_CONDUCTED'}),meeting('4','D','2026-02-04',{meetingConducted:'NOT_CONDUCTED'}),meeting('5','D','2026-02-05')];
 const result=cycles.buildClientContactCycles(directory,records,'RM1',true,new Date(2026,11,8));
 assert.deepEqual(result[0],{label:'Jan–Feb',total:3,unique:2,notMet:2,physicalUnique:0,phoneUnique:1});
 assert.deepEqual(result[1],{label:'Mar–Apr',total:0,unique:0,notMet:4,physicalUnique:0,phoneUnique:0});
});

test('calendar boundaries, assignment dates, employee scope, corrections and confirmed dates apply',()=>{
 const directory=[client('A',{clientId:1}),client('B',{assignmentDate:'2026-03-01'}),client('C',{assignedSalesPersonCode:'SC2'})];
 const records=[meeting('1','A','2026-03-01',{newMeetingDate:'2026-02-28'}),meeting('2','A','2026-03-01'),meeting('3','B','2026-02-28'),meeting('4','A','2026-01-01',{assignedEmployeeCode:'SC2'}),meeting('5','A','2026-01-01'),meeting('5','A','2026-01-01',{meetingConducted:'NOT_CONDUCTED'}),meeting('6','A','2026-01-03',{verificationStatus:'REJECTED'})];
 const result=cycles.buildClientContactCycles(directory,records,'RM1',true,new Date(2026,2,5));
 assert.deepEqual(result[0],{label:'Jan–Feb',total:1,unique:1,notMet:0,physicalUnique:0,phoneUnique:0});
 assert.deepEqual(result[1],{label:'Mar–Apr',total:1,unique:1,notMet:1,physicalUnique:0,phoneUnique:0});
 assert.equal(result[2].notMet,null);
 assert.ok(cycles.buildClientContactCycles(directory,records,'RM1',false).every(cycle=>cycle.total===null));
});

 test('card counts and detail groups agree for total, unique and not met',()=>{
 const directory=Array.from({length:786},(_,i)=>client(`C${i}`));
 const records=Array.from({length:463},(_,i)=>meeting(`M${i}`,`C${i%233}`,'2026-11-20'));
 records.push(records[0]);
 const now=new Date(2026,11,9);
 const details=cycles.getClientContactCycleDetails(directory,records,'RM1',5,now);
 const counts=cycles.buildClientContactCycles(directory,records,'RM1',true,now)[5];
 assert.equal(details.meetings.length,463);
 assert.equal(details.metClients.length,233);
 assert.equal(details.notMetClients.length,553);
 assert.equal(counts.total,details.meetings.length);
 assert.equal(counts.unique,details.metClients.length);
 assert.equal(counts.notMet,details.notMetClients.length);
 assert.equal(new Set(details.metClients.map(client=>client.clientCode)).size,233);
 assert.ok(!details.notMetClients.some(client=>details.metClients.includes(client)));
});
 test('detail lists use the selected period, corrected dates, identity fallback and assignment date',()=>{
 const directory=[client('A',{clientId:1}),client('B'),client('C',{assignmentDate:'2026-12-02'}),client('D',{assignedSalesPersonCode:'OTHER'})];
 const records=[meeting('1','A','2026-10-31'),meeting('2',undefined,'2026-11-03',{clientId:1}),
  meeting('3','B','2026-11-01',{newMeetingDate:'2026-10-31'}),meeting('4','C','2026-12-01'),
  meeting('5','B','2026-12-10'),meeting('6','B','2026-11-02',{verificationStatus:'REJECTED'}),
  meeting('7','B','2026-11-02',{assignedEmployeeCode:'OTHER'})];
 const group=cycles.getClientContactCycleDetails(directory,records,'RM1',5,new Date(2026,11,9));
 assert.deepEqual(group.meetings.map(row=>row.meetingCode),['2']);
 assert.deepEqual(group.metClients.map(row=>row.clientCode),['A']);
 assert.deepEqual(group.notMetClients.map(row=>row.clientCode),['B','C']);
 assert.equal(cycles.getClientContactCycleDetails(directory,records,'RM1',5,new Date(2026,9,1)).available,false);
});

test('physical and phone graphs count distinct clients independently without counting repeats or unknown modes',()=>{
 const directory=['A','B','C','D','E','F'].map(code=>client(code));
 const records=[meeting('1','A','2026-11-02',{meetingMode:'PHYSICAL'}),meeting('2','A','2026-11-03',{meetingMode:'PHYSICAL'}),
  meeting('3','A','2026-11-04',{meetingMode:'PHONE'}),meeting('4','B','2026-11-04',{meetingMode:'PHONE CALL'}),
  meeting('5','B','2026-11-05',{meetingMode:'TELEPHONIC'}),meeting('6','C','2026-11-06',{meetingMode:'VIRTUAL/ONLINE'}),
  meeting('7','D','2026-11-07'),meeting('8','E','2026-11-08',{meetingMode:'PHYSICAL',meetingConducted:'NOT_CONDUCTED'}),
  meeting('9','F','2026-11-08',{meetingMode:'PHONE',verificationStatus:'REJECTED'}),
  meeting('10','E','2026-10-31',{meetingMode:'PHYSICAL'})];
 const result=cycles.buildClientContactCycles(directory,records,'RM1',true,new Date(2026,11,10))[5];
 assert.equal(result.unique,4);
 assert.equal(result.physicalUnique,1);
 assert.equal(result.phoneUnique,2);
 assert.equal(result.notMet,2);
 const pending=cycles.buildClientContactCycles(directory,records,'RM1',false)[5];
 assert.equal(pending.physicalUnique,null);
 assert.equal(pending.phoneUnique,null);
});
