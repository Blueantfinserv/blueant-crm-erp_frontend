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
const {loadVerifiedSummaryExport:run,resolveVerifiedSummaryExportFields:enrich,VERIFIED_SUMMARY_EXPORT_HEADERS:headers,verifiedSummaryExportRows:rows}=load(path.join(__dirname,'../verifiedSummaryExport.ts'));
const lead=i=>({meetingCode:'L'+i,clientName:'Client '+i,employeeName:'Vikram',employeeCode:'VA0607',employeeRole:'RM',meetingDate:'2026-11-01',meetingConducted:'CONDUCTED',verificationStatus:'VERIFIED',businessGenerated:'NO'});
const client=i=>({meetingCode:'C'+i,clientId:i,clientName:'Client '+i,assignedEmployeeName:'Divya Gupta',assignedEmployeeCode:'DG1906',employeeRole:'SC',meetingDate:'2026-11-02',meetingConducted:'CONDUCTED',verificationStatus:'VERIFIED',businessGenerated:'NO'});
const dependencies=(overrides={})=>({scope:()=> 'user:session',leads:async()=>[],clients:async()=>[],leadSearch:async()=>{throw Error('Unexpected search');},...overrides});
const view={search:'',filters:{}};

test('prospect exports hydrate missing search-summary fields only through the prospect detail endpoint',async()=>{
 let reads=0;
 const complete={...lead(1),panNumber:'PAN1',address:'Address',location:'Noida'};
 const enriched=await enrich([complete,{...lead(2)}],{scope:()=> 'A',
  meeting:async()=>assert.fail('A prospect cannot use client details'),profile:async()=>assert.fail('No client profile for prospects'),
  prospectMeeting:async code=>{reads++;return{...lead(2),meetingCode:code,panNumber:'PAN2',address:'Delhi address',location:'Delhi'};},
 },new AbortController().signal);
 assert.equal(reads,1);assert.equal(enriched[0].panNumber,'PAN1');assert.equal(enriched[1].panNumber,'PAN2');
 assert.equal(rows(enriched)[1][3],'Delhi address');
 await assert.rejects(enrich([lead(2)],{scope:()=> 'A',meeting:async()=>assert.fail(),profile:async()=>assert.fail(),
  prospectMeeting:async()=>({...lead(999)}),},new AbortController().signal),/identity mismatch/);
});
test('summary export has exactly the ten requested columns with CSV-ready values',()=>{
 assert.deepEqual(headers,['Client Name','SM/RM/SC Name','PAN Number','Address','Location','Business Generated','SIP STP Start','Lumpsum Switch / Change','Change of Broker','Meeting Date']);
 const input=[{...lead(1),panNumber:'ABCDE1234F',residentialAddress:'House 1',currentCity:'Delhi'},{clientName:'A, "quoted"',assignedEmployeeName:'SC',address:'Clinic 2',meetingLocation:'Noida'}];
 const before=structuredClone(input);
 assert.deepEqual(rows(input),[['Client 1','Vikram','ABCDE1234F','House 1','Delhi','No','','','','2026-11-01'],['A, "quoted"','SC','','Clinic 2','Noida','','','','','']]);
 assert.deepEqual(input,before);
});

test('business columns export the three category amounts including zero and exclude unrelated products',()=>{
 const record={...client(1),businessGenerated:'YES',investmentAmount:999999,businessItems:[
  {businessType:'SIP_STP_START',amount:100.10},{businessType:'SIP STP Start',amount:50.20},
  {businessType:'Lumpsum Switch / Change',amount:5000},{businessType:'CHANGE_OF_BROKER',amount:0},
  {businessType:'Redeem',amount:9000},
 ]};
 assert.deepEqual(rows([record])[0].slice(5),['Yes',150.3,5000,0,'2026-11-02']);
 assert.deepEqual(rows([{...record,businessGenerated:'NO'}])[0].slice(5),['No','','','','2026-11-02']);
 assert.deepEqual(rows([{...record,businessItems:[{businessType:'SIP STP Start',amount:null}]}])[0].slice(5),['Yes','','','','2026-11-02']);
});

test('complete address and PAN still hydrate missing business answers without extra profile reads',async()=>{
 let calls=0;
 const record={...client(1),isClientMeeting:true,clientCode:'C1',panNumber:'PAN',residentialAddress:'Submitted',currentCity:'Delhi',businessGenerated:undefined};
 const result=await enrich([record],{scope:()=> 'A',meeting:async code=>{calls++;return{meetingCode:code,clientCode:'C1',businessGenerated:'YES',businessItems:[{businessType:'Lumpsum Switch / Change',amount:1250}]};},profile:async()=>assert.fail('PAN exists')},new AbortController().signal);
 assert.equal(calls,1);
 assert.deepEqual(rows(result)[0],['Client 1','Divya Gupta','PAN','Submitted','Delhi','Yes','',1250,'','2026-11-02']);
 assert.equal(record.businessGenerated,undefined);
});

test('export uses the specific meeting address/city and a deduplicated client PAN profile',async()=>{
 const input=[{...client(1),isClientMeeting:true,clientCode:'C1',meetingCode:'M1',meetingLocation:'Wrong GPS location'},
 {...client(1),isClientMeeting:true,clientCode:'C1',meetingCode:'M2'},
 {...client(2),isClientMeeting:true,clientCode:'C2',meetingCode:'M3',mobileNumber:'9999999999'},
 {...client(1),isClientMeeting:true,clientCode:'C1',meetingCode:'M1',mobileNumber:'9999999999'}];
 const before=structuredClone(input),details=[],profiles=[];
 const result=await enrich(input,{scope:()=> 'A',meeting:async code=>{details.push(code);return{meetingCode:code,clientCode:code==='M3'?'C2':'C1',residentialAddress:'Submitted '+code,currentCity:'City '+code};},
 profile:async code=>{profiles.push(code);return{clientCode:code,panNumber:'PAN-'+code,residentialAddress:'Wrong profile address',location:'Wrong profile city'};}},new AbortController().signal);
 assert.deepEqual(details.sort(),['M1','M2','M3']);assert.deepEqual(profiles.sort(),['C1','C2']);
 assert.deepEqual(rows(result).map(row=>row.slice(2,5)),[['PAN-C1','Submitted M1','City M1'],['PAN-C1','Submitted M2','City M2'],['PAN-C2','Submitted M3','City M3'],['PAN-C1','Submitted M1','City M1']]);assert.deepEqual(input,before);
});

test('complete meeting fields avoid detail reads and only a missing PAN requests profile',async()=>{
 let details=0,profiles=0;
 const result=await enrich([{...client(1),isClientMeeting:true,clientCode:'C1',residentialAddress:'Submitted',currentCity:'City'},
 {...client(2),isClientMeeting:true,panNumber:'KNOWN',residentialAddress:'Existing',currentCity:'Noida'},lead(3)],{scope:()=> 'A',meeting:async()=>{details++;throw Error('Unnecessary');},profile:async code=>{profiles++;return{clientCode:code,panNumber:'PAN'};}},new AbortController().signal);
 assert.equal(details,0);assert.equal(profiles,1);assert.equal(result.length,3);
});

test('701 meeting detail lookups are bounded at four and preserve all rows in order',async()=>{
 let active=0,peak=0,calls=0;
 const records=Array.from({length:701},(_,i)=>({...client(i),isClientMeeting:true,clientCode:'C'+i,panNumber:'KNOWN'}));
 const result=await enrich(records,{scope:()=> 'A',meeting:async code=>{calls++;peak=Math.max(peak,++active);await new Promise(resolve=>setImmediate(resolve));active--;return{meetingCode:code,residentialAddress:'Address '+code,currentCity:'City '+code};},profile:async()=>assert.fail('PAN already present')},new AbortController().signal);
 assert.equal(calls,701);assert.ok(peak<=4);assert.deepEqual(result.map(row=>row.meetingCode),records.map(row=>row.meetingCode));
});

test('absent, null and placeholder meeting fields never use profile or GPS address/location',async()=>{
 for(const fields of [{},{residentialAddress:null,currentCity:null},{residentialAddress:'Not provided',currentCity:'No Provided'}]){
 const result=await enrich([{...client(1),isClientMeeting:true,clientCode:'C1',location:'Wrong general location',address:'Wrong general address'}],{scope:()=> 'A',meeting:async code=>({meetingCode:code,...fields}),profile:async()=>({clientCode:'C1',panNumber:'PAN',residentialAddress:'Wrong profile',location:'Wrong profile'})},new AbortController().signal);
 assert.deepEqual(rows(result)[0],['Client 1','Divya Gupta','PAN','','','No','','','','2026-11-02']);
 }
});

test('missing meeting identity, mismatched details/profile and failed reads reject export',async()=>{
 const record={...client(1),isClientMeeting:true,clientCode:'C1'};
 const profile=async()=>({clientCode:'C1',panNumber:'PAN'});
 await assert.rejects(enrich([{...record,meetingCode:undefined}],{scope:()=> 'A',meeting:async()=>assert.fail('Unsafe lookup'),profile},new AbortController().signal),/Meeting code is missing/);
 for(const meeting of [async()=>({meetingCode:'OTHER'}),async()=>({clientCode:'OTHER'}),async()=>({clientId:2}),async()=>{throw Error('HTTP 403');}]){
 await assert.rejects(enrich([record],{scope:()=> 'A',meeting,profile},new AbortController().signal),/identity mismatch|HTTP 403/);
 }
 await assert.rejects(enrich([{...record,residentialAddress:'Submitted',currentCity:'City'}],{scope:()=> 'A',meeting:async()=>assert.fail('Not needed'),profile:async()=>({clientCode:'OTHER'})},new AbortController().signal),/identity mismatch/);
});

test('export cancels remaining detail reads on failure and checks account changes',async()=>{
 const controller=new AbortController();controller.abort();
 await assert.rejects(enrich([],{scope:()=> 'A',meeting:async()=>assert.fail('Cancelled'),profile:async()=>assert.fail('Cancelled')},controller.signal),{name:'AbortError'});
 let scope='A';
 await assert.rejects(enrich([{...client(1),isClientMeeting:true,clientCode:'C1'}],{scope:()=>scope,meeting:async()=>{scope='B';return{residentialAddress:'PRIVATE'};},profile:async()=>assert.fail('Changed account')},new AbortController().signal),/session changed/);
 const signals=[];
 await assert.rejects(enrich([1,2,3,4,5].map(i=>({...client(i),isClientMeeting:true,clientCode:'C'+i})),{scope:()=> 'A',meeting:async(code,signal)=>{signals.push(signal);if(code==='C1')throw Error('HTTP 500');await new Promise(resolve=>setImmediate(resolve));return{meetingCode:code};},profile:async()=>assert.fail('Detail stage failed')},new AbortController().signal),/HTTP 500/);
 assert.ok(signals.every(signal=>signal.aborted));assert.ok(signals.length<=4);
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
