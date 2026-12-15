const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(name,globals={}) {
 const exported={};const source=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports',...Object.keys(globals),source)(require,exported,...Object.values(globals));return exported;
}
const {VERIFIED_MEETING_EXPORT_HEADERS:headers,verifiedMeetingExportRows:rows}=load('verifiedMeetingExport');

test('verified export preserves original nine columns and appends meeting mode and business details',()=>{
 assert.deepEqual(headers,['Name','PAN Number','Sales Person / RM / SC Name','Meeting Date','Next Plan Date','Remarks RM / SC','Remarks PC','Address','Location','Meeting Mode','Business Generated','Business Categories','Investment Type','Total Investment Amount','SIP Amount','Lumpsum Amount','Insurance Amount','Shares Amount','Loan Amount','Service Request','Broker Change']);
 const record={clientName:'Example',mobileNumber:'0987654321',panNumber:'ABCDE1234F',employeeName:'Sales Person',meetingDate:'2026-11-01',nextMeetingDate:'2026-11-05',remarks:'Sales note',verificationRemarks:'PC note',address:'Meeting address',location:'Noida'};
 assert.deepEqual(rows([record])[0].slice(0,9),['Example','ABCDE1234F','Sales Person','2026-11-01','2026-11-05','Sales note','PC note','Meeting address','Noida']);
 assert.equal(rows([record])[0].length,21);
});
test('client export keeps original RM/SC and PC remarks distinct and prefers captured address/city',()=>{
 assert.deepEqual(rows([{isClientMeeting:true,meetingRemarks:'Original RM note',remarks:'Fallback note',verificationRemarks:'PC verified note',residentialAddress:'Captured address',address:'Old address',clinicAddress:'Clinic',currentCity:'Greater Noida',location:'Old city'}])[0].slice(5,9),['Original RM note','PC verified note','Captured address','Greater Noida']);
 assert.equal(rows([{isClientMeeting:true,remarks:'RM only'}])[0][6],'');
});
test('missing fields stay blank; supported employee, remarks and place fallbacks are retained',()=>{
 assert.deepEqual(rows([{}]),[Array(21).fill('')]);
 const result=rows([{assignedEmployeeName:'Fallback person',meetingRemarks:'Meeting note',discussion:'Discussion',clinicAddress:'Clinic address',meetingLocation:'Meeting place'}])[0];
 assert.equal(result[2],'Fallback person');assert.equal(result[5],'Meeting note');assert.equal(result[7],'Clinic address');assert.equal(result[8],'Meeting place');
});
test('all supplied filtered records and duplicate meetings retain their order beyond a mobile page',()=>{
 const records=Array.from({length:80},(_,i)=>({meetingCode:'M'+i,clientName:'Name '+i,employeeName:i%2?'RM':'SC',remarks:'Note '+i}));
 const matching=records.filter(m=>m.employeeName==='SC');matching.push(matching[0]);const before=structuredClone(matching);
 const result=rows(matching);assert.equal(result.length,41);assert.deepEqual(result.map(r=>r[0]),matching.map(r=>r.clientName));assert.deepEqual(matching,before);
});
test('existing Excel-compatible CSV download preserves quoted and multiline values',async()=>{
 let blob,fileName,clicked=false,revoked=false;
 const csv=load('coordinatorExport',{URL:{createObjectURL:value=>{blob=value;return'blob:local-export';},revokeObjectURL:()=>{revoked=true;}},document:{createElement:()=>({set href(value){assert.equal(value,'blob:local-export');},set download(value){fileName=value;},click(){clicked=true;}})}});
 csv.downloadCsv(headers,rows([{clientName:'Name, quoted "value"',remarks:'Line 1\nLine 2'}]),'verified-meetings-test');
 const content=await blob.text();assert.ok(content.includes('"Name, quoted ""value"""'));assert.ok(content.includes('"Line 1\nLine 2"'));assert.equal(fileName,'verified-meetings-test.csv');assert.ok(clicked&&revoked);
});
test('active PC export loads all matching lists and enriches only requested client export fields, preserving password control',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../../SalesCoordinatorScreen.tsx'),'utf8');
 const handler=source.slice(source.indexOf('  const exportVerifiedMeetings ='),source.indexOf('  const salesPersonNamesByCode ='));
 assert.ok(handler.includes('verifiedPager.exportMatches({ search: view.search, clientFilters: { ...view.filters } }'));
 assert.ok(handler.includes('verifiedSummaryExportRows(exportRecords)'));
 assert.ok(handler.includes('resolveVerifiedSummaryExportFields(records'));
 assert.ok(handler.includes('clientMeetingApi.getProfile(code, signal)'));
 assert.ok(handler.includes('clientMeetingApi.getMeeting(code, signal)'));
 assert.doesNotMatch(handler,/resolveVerifiedExportPans|hydrateCoordinatorClientMeeting|mobilePageItems/);
 assert.ok(source.includes('<VerifiedMeetingsExportButton'));
 assert.match(source, /\{tab === 'responses' \? <VerifiedMeetingSearchControls/);
});

test('missing PAN uses stable client profile identity; existing PANs and row data remain untouched',async()=>{
 const {resolveVerifiedExportPans}=load('verifiedMeetingExport');
 const original=[{isClientMeeting:true,clientCode:'C1',clientName:'Vanya',remarks:'RM note'},{isClientMeeting:true,clientCode:'C1',meetingCode:'M2'},{panNumber:'EXISTING',clientCode:'C2'}];
 const before=structuredClone(original);const calls=[];
 const result=await resolveVerifiedExportPans(original,{getMeeting:async()=>{throw Error('Unnecessary meeting call');},getProfile:async code=>{calls.push(code);return{clientCode:code,panNumber:'ABCDE1234F'};}});
 assert.deepEqual(calls,['C1']);assert.equal(result.unresolved,0);assert.deepEqual(result.meetings.map(m=>m.panNumber),['ABCDE1234F','ABCDE1234F','EXISTING']);assert.equal(result.meetings[0].remarks,'RM note');assert.deepEqual(original,before);
});

test('legacy cached client meetings recover client code from meeting details, deduplicated',async()=>{
 const {resolveVerifiedExportPans}=load('verifiedMeetingExport');let detailCalls=0,profileCalls=0;
 const result=await resolveVerifiedExportPans([{isClientMeeting:true,meetingCode:'M1'},{isClientMeeting:true,meetingCode:'M1'}],{getMeeting:async code=>{detailCalls++;return{meetingCode:code,clientCode:'C1'};},getProfile:async()=>{profileCalls++;return{panNumber:'ABCDE1234F'};}});
 assert.equal(detailCalls,1);assert.equal(profileCalls,1);assert.equal(result.unresolved,0);
});

test('failed profiles and mismatched client identities stay blank without blocking successful rows',async()=>{
 const {resolveVerifiedExportPans}=load('verifiedMeetingExport');
 const result=await resolveVerifiedExportPans(['fail','wrong','good'].map(clientCode=>({isClientMeeting:true,clientCode,mobileNumber:'9876543210'})),{getMeeting:async()=>({}),getProfile:async code=>{if(code==='fail')throw Error('403');return{clientCode:code==='wrong'?'OTHER':code,panNumber:'ABCDE1234F'};}});
 assert.equal(result.unresolved,2);assert.deepEqual(rows(result.meetings).map(r=>r[1]),['','','ABCDE1234F']);
});

test('PAN recovery bounds concurrency and does not fetch prospect meetings',async()=>{
 const {resolveVerifiedExportPans}=load('verifiedMeetingExport');let active=0,peak=0,calls=0;
 const result=await resolveVerifiedExportPans([...Array.from({length:20},(_,i)=>({isClientMeeting:true,clientCode:'C'+i})),{meetingCode:'PROSPECT'}],{getMeeting:async()=>{throw Error('Unexpected');},getProfile:async()=>{calls++;peak=Math.max(peak,++active);await new Promise(r=>setTimeout(r,1));active--;return{panNumber:'ABCDE1234F'};}});
 assert.equal(calls,20);assert.ok(peak<=4&&peak>1);assert.equal(result.meetings.length,21);assert.equal(result.unresolved,0);
});


test('phone is never substituted into a missing PAN export cell',()=>{
 assert.equal(rows([{mobileNumber:'9876543210'}])[0][1],'');
});

test('business Yes exports all category amounts, total and non-monetary selections',()=>{
 const meeting={meetingMode:'PHYSICAL',businessGenerated:'YES',businessItems:[{businessType:'SIP',amount:5000},{businessType:'LUMP_SUM',amount:100000},{businessType:'INSURANCE',amount:20000},{businessType:'SHARES',amount:0},{businessType:'LOAN',amount:30000},{businessType:'SERVICE_REQUEST',amount:null},{businessType:'BROKER_CHANGE',amount:null}]};
 const result=rows([meeting])[0];
 assert.deepEqual(result.slice(9),['PHYSICAL','Yes','SIP; LUMP SUM; INSURANCE; SHARES; LOAN; SERVICE REQUEST; BROKER CHANGE','',155000,5000,100000,20000,0,30000,'Yes','Yes']);
});
test('business No hides stale amounts; missing answer stays blank; legacy totals are not allocated to categories',()=>{
 assert.deepEqual(rows([{businessGenerated:'NO',investmentAmount:123,businessItems:[{businessType:'SIP',amount:123}]}])[0].slice(10),['No',...Array(10).fill('')]);
 assert.deepEqual(rows([{investmentAmount:123}])[0].slice(10),Array(11).fill(''));
 const legacy=rows([{businessGenerated:'YES',businessTypes:['SIP','SERVICE_REQUEST'],investmentType:'MONTHLY',investmentAmount:5000}])[0];
 assert.equal(legacy[12],'MONTHLY');assert.equal(legacy[13],5000);assert.equal(legacy[14],'');assert.equal(legacy[19],'Yes');
});
test('export recovers missing meeting/business fields even with PAN already loaded, without extra profile calls',async()=>{
 const {resolveVerifiedExportPans}=load('verifiedMeetingExport');let calls=0;
 const result=await resolveVerifiedExportPans([{isClientMeeting:true,meetingCode:'M',clientCode:'C',panNumber:'ABCDE1234F',businessGenerated:'YES',remarks:'Original'}],{getProfile:async()=>{throw Error('Unnecessary profile');},getMeeting:async()=>{calls++;return{meetingCode:'M',clientCode:'C',meetingMode:'PHONE',businessGenerated:'NO',businessItems:[{businessType:'SIP',amount:5000}]};}});
 assert.equal(calls,1);assert.equal(result.meetings[0].businessGenerated,'YES');assert.equal(result.meetings[0].remarks,'Original');assert.equal(rows(result.meetings)[0][14],5000);assert.equal(rows(result.meetings)[0][9],'PHONE');
});
