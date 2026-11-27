const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file);
 const ex={};cache.set(file,ex);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports',code)(name=>name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name),ex);return ex;
}
const {loadVerifiedSummaryExport:run,VERIFIED_SUMMARY_EXPORT_HEADERS:headers,verifiedSummaryExportRows:rows}=load(path.join(__dirname,'../verifiedSummaryExport.ts'));
const lead=i=>({meetingCode:'L'+i,clientName:'Client '+i,employeeName:'Vikram',employeeCode:'VA0607',employeeRole:'RM',meetingDate:'2026-11-01',meetingConducted:'CONDUCTED',verificationStatus:'VERIFIED'});
const client=i=>({meetingCode:'C'+i,clientId:i,clientName:'Client '+i,assignedEmployeeName:'Divya Gupta',assignedEmployeeCode:'DG1906',employeeRole:'SC',meetingDate:'2026-11-02',meetingConducted:'CONDUCTED',verificationStatus:'VERIFIED'});
const dependencies=(overrides={})=>({scope:()=> 'user:session',leads:async()=>[],clients:async()=>[],leadSearch:async()=>{throw Error('Unexpected search');},...overrides});
const view={search:'',filters:{}};
test('summary export has exactly four columns with CSV-ready values',()=>{
 assert.deepEqual(headers,['Client Name','SM/RM/SC Name','Meeting Date','Conducted Status']);
 const input=[lead(1),{clientName:'A, "quoted"',assignedEmployeeName:'SC',meetingDate:null}];
 const before=structuredClone(input);
 assert.deepEqual(rows(input),[['Client 1','Vikram','2026-11-01','CONDUCTED'],['A, "quoted"','SC','','']]);
 assert.deepEqual(input,before);
});
test('exports all 750+ mixed matches, deduplicates by source and code, without detail/profile reads',async()=>{
 const leads=Array.from({length:400},(_,i)=>lead(i)),clients=Array.from({length:351},(_,i)=>client(i));
 const result=await run(dependencies({leads:async()=>[...leads,leads[0]],clients:async()=>[...clients,clients[0]]}),view,new AbortController().signal);
 assert.equal(result.length,751);assert.equal(rows(result).length,751);
 assert.equal(result.at(-1).employeeName,'Divya Gupta');
});
test('employee keyword matches include every backend search page and retain independent dropdown filters',async()=>{
 for(const search of ['Vikram','VA0607','RM','Backend-only match']){
  const all=Array.from({length:205},(_,i)=>lead(i)),calls=[];
  const result=await run(dependencies({leads:async()=>all,leadSearch:async(keyword,page,size)=>{
   assert.equal(keyword,search);assert.equal(size,100);calls.push(page);
   return{content:all.slice(page*size,(page+1)*size),totalElements:205,totalPages:3};
  }}),{search,filters:{employeeRole:'RM',meetingDate:'range:2026-11-01,2026-11-01'}},new AbortController().signal);
  assert.equal(result.length,205);assert.deepEqual(calls,[0,1,2]);
 }
});
test('client filters use normalized employee and conducted fields; null followup is preserved',async()=>{
 const record={...client(1),nextFollowupDate:null,nextPlanDate:'2027-01-01'};
 const result=await run(dependencies({clients:async()=>[record, {...client(2),meetingConducted:'NOT_CONDUCTED'}],leads:async()=>[lead(1)]}),
  {search:'',filters:{employeeRole:'SC',employeeName:'Divya Gupta',meetingConducted:'CONDUCTED'}},new AbortController().signal);
 assert.equal(result.length,1);assert.equal(result[0].nextMeetingDate,null);assert.equal(rows(result)[0][1],'Divya Gupta');
});
test('later search page failure rejects entire export and cancels other work',async()=>{
 let otherSignal;
 await assert.rejects(run(dependencies({leads:async signal=>{otherSignal=signal;return [lead(0)];},leadSearch:async(_,page)=>{
  if(page)throw Error('HTTP 429');return{content:[lead(0)],totalPages:2,totalElements:2};
 }}),{search:'Vikram',filters:{}},new AbortController().signal),/HTTP 429/);
 assert.equal(otherSignal.aborted,true);
});
test('client page failure is never exported as zero records',async()=>{
 await assert.rejects(run(dependencies({clients:async()=>{throw Error('HTTP 403');}}),view,new AbortController().signal),/HTTP 403/);
});
test('real client search helper retrieves every page of 735 filtered records with bounded concurrency',async()=>{
 const {searchClientVerifications}=load(path.join(__dirname,'../clientVerificationSearch.ts'));
 const records=Array.from({length:735},(_,i)=>client(i));let active=0,peak=0;const calls=[];
 const result=await run(dependencies({clients:(keyword,filters,signal)=>searchClientVerifications(async(body,page,size)=>{
  calls.push(page);assert.equal(body.verificationStatus,'VERIFIED');assert.equal(body.employeeName,'Divya Gupta');
  peak=Math.max(peak,++active);await new Promise(resolve=>setTimeout(resolve,1));active--;
  return{content:records.slice(page*size,(page+1)*size),totalPages:8,totalElements:735};
 },keyword,filters,signal)}),{search:'',filters:{employeeName:'Divya Gupta'}},new AbortController().signal);
 assert.equal(result.length,735);assert.deepEqual(calls.sort((a,b)=>a-b),[0,1,2,3,4,5,6,7]);assert.ok(peak<=3);
});
test('incomplete and changing lead search totals fail explicitly',async()=>{
 for(const secondTotal of [3,2]){
  await assert.rejects(run(dependencies({leads:async()=>[lead(0)],leadSearch:async(_,page)=>({content:[lead(0)],totalPages:2,totalElements:page?secondTotal:2})}),{search:'Vikram',filters:{}},new AbortController().signal),/changed|incomplete/);
 }
});
test('stable lead identity mismatch rejects, without matching by client name/mobile',async()=>{
 await assert.rejects(run(dependencies({leads:async()=>[{...lead(1),leadCode:'OTHER'}],leadSearch:async()=>({content:[{...lead(1),leadCode:'LEAD-A'}],totalElements:1,totalPages:1})}),{search:'Vikram',filters:{}},new AbortController().signal),/identity/);
});
test('cancelled export performs no reads and session changes reject cached results',async()=>{
 let calls=0;const controller=new AbortController();controller.abort();
 await assert.rejects(run(dependencies({leads:async()=>{calls++;return[];}}),view,controller.signal),{name:'AbortError'});assert.equal(calls,0);
 let scope='A';
 await assert.rejects(run(dependencies({scope:()=>scope,clients:async()=>{scope='B';return[];}}),view,new AbortController().signal),/session changed/);
});
