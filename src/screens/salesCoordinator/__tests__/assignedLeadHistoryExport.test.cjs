const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const file=path.resolve(__dirname,'../assignedLeadHistoryExport.ts'),ex={};
new Function('exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(ex);
const run=ex.loadAssignedLeadHistoryExport;
const lead={leadId:1,leadCode:'LEAD-1',uniqueLeadId:'UNIQUE-1',clientName:'Dr Example',mobileNumber:'9876543210',assignedEmployeeName:'Tejprakash Sharma',leadStatus:'WORK_IN_PROGRESS'};
const meeting=(code,date='2026-11-01',more={})=>({meetingCode:code,meetingDate:date,meetingConducted:'CONDUCTED',...more});
const reads=(overrides={})=>({scope:()=> 'A',getHistory:async()=>({data:[]}),getMeeting:async()=>{throw Error('Unexpected detail read');},...overrides});
const signal=()=>new AbortController().signal;
const baseHeaders=['Lead Name','Mobile Number','Assigned To','Last Meeting Date','Number of Meetings Conducted','Last Remarks','Lead Status'];
test('five historical meetings produce combined date/status columns after the seven requested lead fields',async()=>{
 const source=[meeting('M5','2026-11-05'),meeting('M1'),meeting('M3','2026-11-03'),meeting('M2','2026-11-02'),meeting('M4','2026-11-04')];
 const before=structuredClone(source),output=await run([lead],reads({getHistory:async id=>{assert.equal(id,'UNIQUE-1');return{data:source};}}),signal());
 assert.deepEqual(output.headers,[...baseHeaders,...Array.from({length:5},(_,i)=>`Meeting ${i+1}`)]);
 assert.deepEqual(output.rows[0],['Dr Example','9876543210','Tejprakash Sharma','05/11/2026','5','','WORK IN PROGRESS',...Array.from({length:5},(_,i)=>`0${i+1}/11/2026 - Conducted`)]);
 assert.deepEqual(source,before);
});
test('different meeting counts keep one row per lead, rectangular columns and blank cells for zero meetings',async()=>{
 const selected=[lead,{leadId:2,clientName:'No meetings'},{leadId:3,clientName:'One meeting'}];
 const output=await run(selected,reads({getHistory:async id=>({data:id==='UNIQUE-1'?[meeting('M1'),meeting('M2')]:id==='3'?[meeting('M3')]:[]})}),signal());
 assert.equal(output.rows.length,3);assert.equal(output.headers.length,9);
 assert.ok(output.rows.every(row=>row.length===9));assert.deepEqual(output.rows[1],['No meetings','','','','0','','','','']);
 assert.deepEqual(output.rows[2].slice(8),['']);
});
test('all historical statuses retain their own dates with conducted count excluding not-conducted records',async()=>{
 const values=[meeting('A','2026-11-01',{meetingConducted:'NOT_CONDUCTED',meetingStatus:'COMPLETED'}),
  ...['SCHEDULED','RESCHEDULED','CANCELLED','NO_SHOW','NOT_CONDUCTED','COMPLETED'].map((meetingStatus,i)=>({meetingCode:'S'+i,meetingDate:'2030-01-0'+(i+1),meetingStatus}))];
 const output=await run([lead],reads({getHistory:async()=>({data:values})}),signal());
 assert.equal(output.rows[0].length,14);assert.equal(output.rows[0][output.headers.indexOf('Meeting 1')],'01/11/2026 - Not Conducted');assert.equal(output.rows[0][output.headers.indexOf('Number of Meetings Conducted')],'1');
 assert.equal(output.rows[0][output.headers.indexOf('Last Meeting Date')],'06/01/2030');
 assert.equal(output.rows[0][output.headers.indexOf('Meeting 2')],'01/01/2030 - Not Conducted');assert.equal(output.rows[0][output.headers.indexOf('Meeting 7')],'06/01/2030 - Conducted');
});
test('deduplicates meeting code and ID including bridged aliases; latest duplicate revision wins',async()=>{
 const history=[meeting('A'),{id:7,meetingDate:'2026-11-01',meetingStatus:'COMPLETED'},meeting('A','2026-11-01',{id:7}),
  meeting('B','2026-11-03',{updatedAt:'2026-11-03',meetingConducted:'NOT_CONDUCTED'}),meeting('B','2026-11-02',{updatedAt:'2026-11-02'})];
 const output=await run([lead],reads({getHistory:async()=>({data:history})}),signal());
 assert.equal(output.headers.length,9);assert.deepEqual(output.rows[0].slice(baseHeaders.length),['01/11/2026 - Conducted','03/11/2026 - Not Conducted']);assert.equal(output.rows[0][output.headers.indexOf('Number of Meetings Conducted')],'1');
});
test('requests details only for absent date/status and validates the returned meeting identity',async()=>{
 const calls=[];
 const output=await run([lead],reads({getHistory:async()=>({data:[meeting('complete'),{meetingCode:'missing'}]}),getMeeting:async code=>{calls.push(code);return{data:meeting(code,'2026-11-02',{leadId:1})};}}),signal());
 assert.deepEqual(calls,['missing']);assert.equal(output.rows[0][output.headers.indexOf('Meeting 2')],'02/11/2026 - Conducted');
 await assert.rejects(run([lead],reads({getHistory:async()=>({data:[{meetingCode:'missing'}]}),getMeeting:async()=>({data:meeting('OTHER')})}),signal()),/identity mismatch/);
});
test('null dates are explicit in combined cells; absent or invalid dates require confirmation',async()=>{
 const output=await run([lead],reads({getHistory:async()=>({data:[meeting('null',null)]})}),signal());assert.deepEqual(output.rows[0].slice(baseHeaders.length),['Date unavailable - Conducted']);
 await assert.rejects(run([lead],reads({getHistory:async()=>({data:[meeting('invalid','2026-02-30')]}),getMeeting:async()=>({data:meeting('invalid','2026-02-30')})}),signal()),/cannot be confirmed/);
});
test('never joins leads using a shared mobile number, rejects conflicting history identities',async()=>{
 const selected=[{...lead,mobileNumber:'9999999999'},{leadId:2,clientName:'Other',mobileNumber:'9999999999'}],calls=[];
 const output=await run(selected,reads({getHistory:async id=>{calls.push(id);return{data:[meeting('M'+id)]};}}),signal());
 assert.equal(output.rows.length,2);assert.deepEqual(calls,['UNIQUE-1','2']);
 for(const more of [{leadId:2},{leadCode:'OTHER'},{isClientMeeting:true}])await assert.rejects(run([lead],reads({getHistory:async()=>({data:[meeting('M','2026-11-01',more)]})}),signal()),/another lead/);
 await assert.rejects(run(selected,reads({getHistory:async()=>({data:[meeting('SHARED')]})}),signal()),/conflicting leads/);
});
test('exports all 705 selected leads and deduplicates repeated lead IDs without extra history reads',async()=>{
 let calls=0,active=0,peak=0;const progress=[];
 const selected=Array.from({length:705},(_,i)=>({...lead,leadId:i,uniqueLeadId:'U'+i,clientName:'Client '+i}));
 selected.push({...selected[0],uniqueLeadId:'ALIAS',assignedAt:'2026-11-25',clientName:'Newest'});
 const output=await run(selected,reads({getHistory:async()=>{calls++;peak=Math.max(peak,++active);await new Promise(resolve=>setImmediate(resolve));active--;return{data:[]};}}),signal(),(done,total)=>progress.push([done,total]));
 assert.equal(output.rows.length,705);assert.equal(calls,705);assert.equal(peak,50);assert.equal(output.rows[0][0],'Newest');assert.deepEqual(progress.at(-1),[705,705]);
});
test('a failed history or detail request rejects the whole export and cancels remaining work',async()=>{
 let liveSignal;
 await assert.rejects(run([lead,{leadId:2}],reads({getHistory:async(id,current)=>{liveSignal=current;if(id==='UNIQUE-1')throw Error('HTTP 403');return{data:[]};}}),signal()),/HTTP 403/);
 assert.equal(liveSignal.aborted,true);
 await assert.rejects(run([lead],reads({getHistory:async()=>({data:[{meetingCode:'M'}]}),getMeeting:async()=>{throw Error('HTTP 429');}}),signal()),/HTTP 429/);
 await assert.rejects(run([lead],reads({getHistory:async()=>({})}),signal()),/incomplete/);
});
test('missing identities fail explicitly, cancellation and account changes cannot produce a file',async()=>{
 await assert.rejects(run([{clientName:'No ID',mobileNumber:'9999999999'}],reads(),signal()),/identity/);
 await assert.rejects(run([lead],reads({getHistory:async()=>({data:[{meetingDate:'2026-11-01'}]})}),signal()),/identity/);
 let calls=0;const controller=new AbortController();controller.abort();
 await assert.rejects(run([lead],reads({getHistory:async()=>{calls++;return{data:[]};}}),controller.signal),{name:'AbortError'});assert.equal(calls,0);
 let scope='A';await assert.rejects(run([lead],reads({scope:()=>scope,getHistory:async()=>{scope='B';return{data:[]};}}),signal()),/session changed/);
});
test('Assigned export handler uses all filtered leads, no full meeting catalog or Verified history, and suppresses download on failure',async()=>{
 const source=fs.readFileSync(path.resolve(__dirname,'../../SalesCoordinatorScreen.tsx'),'utf8');
 const handler=source.slice(source.indexOf('  const exportAssignedLeads ='),source.indexOf('  const refreshPendingMeetings ='));
 assert.ok(handler.includes('loadAssignedLeadHistoryExport(visibleAssignedLeads'));
 assert.doesNotMatch(handler,/pagedAssignedLeads|getAllMeetingRecords|verifiedPager\.loadAll|loadAssignedLeadMeetingSummaries/);
 assert.ok(source.includes('PasswordProtectedExportButton kind="assigned"'));
 const code=ts.transpileModule(handler,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 let downloads=0,error;const ctx={assignedExportInFlight:{current:false},Platform:{OS:'web'},backgroundControllers:{current:new Set()},mounted:{current:true},
  setExportingAssignedLeads(){},setAssignedExportError(value){error=value;},setAssignedExportProgress(){},visibleAssignedLeads:[lead],
  loadAssignedLeadHistoryExport:async()=>{throw Error('History unavailable');},downloadCsv:()=>{downloads++;}};
 const runHandler=new Function('ctx','with(ctx){'+code+';return exportAssignedLeads;}')(ctx);
 await runHandler();assert.equal(downloads,0);assert.match(error,/History unavailable/);assert.equal(ctx.assignedExportInFlight.current,false);assert.equal(ctx.backgroundControllers.current.size,0);
});

test('exports requested lead fields once and uses the latest available meeting remark with lead fallback',async()=>{
 const selected=[{...lead,mobileNumber:'9876543210',speciality:'Cardiology',clinicAddress:'Clinic address',location:'Noida',remarks:'Lead note'},
  {leadId:2,clientName:'No meeting',remarks:'Assignment note'}];
 const result=await run(selected,reads({getHistory:async id=>({data:id==='UNIQUE-1'?
  [meeting('LATEST','2026-11-09',{remarks:'Latest note'}),meeting('OLDER','2026-11-01',{remarks:'Old note'})]:[]})}),signal());
 const row=Object.fromEntries(result.headers.map((key,index)=>[key,result.rows[0][index]]));
 assert.equal(row['Lead Name'],'Dr Example');
 assert.equal(row['Mobile Number'],'9876543210');
 assert.equal(result.rows[1][result.headers.indexOf('Mobile Number')],'');
 assert.equal(row['Lead Status'],'WORK IN PROGRESS');
 assert.equal(row['Assigned To'],'Tejprakash Sharma');assert.equal(row['Number of Meetings Conducted'],'2');
 assert.equal(row['Last Remarks'],'Latest note');
 assert.equal(result.rows[1][result.headers.indexOf('Last Remarks')],'Assignment note');
 for(const key of baseHeaders)assert.equal(result.headers.filter(header=>header===key).length,1);
 assert.ok(result.rows.every(row=>row.length===result.headers.length));
});
test('exports all meeting columns beyond ten and last meeting excludes later un-conducted visits',async()=>{
 const history=Array.from({length:12},(_,index)=>meeting('M'+index,`2026-12-${String(index+1).padStart(2,'0')}`));
 history.push(meeting('SCHEDULED','2026-12-20',{meetingConducted:undefined,meetingStatus:'SCHEDULED'}));
 const output=await run([lead],reads({getHistory:async()=>({data:history})}),signal());
 const row=Object.fromEntries(output.headers.map((header,index)=>[header,output.rows[0][index]]));
 assert.equal(row['Last Meeting Date'],'12/12/2026');assert.equal(row['Number of Meetings Conducted'],'12');
 assert.equal(row['Meeting 12'],'12/12/2026 - Conducted');
 assert.equal(row['Meeting 13'],'20/12/2026 - Not Conducted');
 assert.equal(output.rows[0].length,output.headers.length);
});
