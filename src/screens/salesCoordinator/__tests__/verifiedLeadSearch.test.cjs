const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const output = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/verifiedLeadSearch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const exported={};new Function('exports',output)(exported);
const create=exported.createVerifiedLeadSearch;
const flush=()=>new Promise(done=>setImmediate(done));
const complete=(code,more={})=>({meetingCode:code,clientName:'Arpit',mobileNumber:'9999999999',employeeName:'Rajat',employeeCode:'RG1108',meetingDate:'2026-11-24',nextMeetingDate:null,meetingConducted:'CONDUCTED',aloneWith:'SELF',leadStatus:'WORK_IN_PROGRESS',verifiedBy:'PC1',verifiedAt:'2026-11-25T10:00:00',verificationStatus:'VERIFIED',...more});

test('Verified prospect Details reads only the selected meeting, normalizes full details and leaves list records unchanged', async () => {
 const selected={meetingCode:'BA-MTG-1',leadId:7,leadCode:'L7',clientName:'Prospect',nextMeetingDate:null,verificationStatus:'VERIFIED',profession:'DOCTOR'};
 const before=structuredClone(selected),calls=[],controller=new AbortController();
 const result=await exported.loadVerifiedLeadDetails(selected,async(code,signal)=>{
  calls.push(code);assert.equal(signal,controller.signal);
  return {meetingCode:code,leadId:7,leadCode:'L7',clientName:'Prospect',assignedEmployeeName:'Rajat',address:'Meeting address',remarks:'Sales note',nextPlanDate:'2027-01-04',
   verification:{meetingCode:code,leadId:7,verificationStatus:'VERIFIED',verifiedBy:'PC2',verifiedAt:'2026-11-27T10:00:00',profession:'DOCTOR',meetingTiming:{hour:10,minute:15}}};
 },controller.signal);
 assert.deepEqual(calls,['BA-MTG-1']);assert.equal(result.address,'Meeting address');assert.equal(result.employeeName,'Rajat');
 assert.equal(result.remarks,'Sales note');assert.equal(result.nextMeetingDate,'2027-01-04');assert.equal(result.verifiedBy,'PC2');
 assert.equal(result.profession,'DOCTOR');assert.equal(result.meetingTiming,'10:15:00');assert.equal(result.isClientMeeting,false);
 assert.deepEqual(selected,before);
});

test('Verified prospect Details rejects wrong identities, missing data and failed requests', async () => {
 const selected={meetingCode:'M1',leadId:7,leadCode:'L7'};
 for(const detail of [{meetingCode:'M2'},{meetingCode:'M1',leadId:8},{meetingCode:'M1',leadCode:'L8'},
  {meetingCode:'M1',verification:{meetingCode:'M2'}}]){
  await assert.rejects(exported.loadVerifiedLeadDetails(selected,async()=>detail),/identity mismatch/);
 }
 await assert.rejects(exported.loadVerifiedLeadDetails(selected,async()=>undefined),/unavailable/);
 await assert.rejects(exported.loadVerifiedLeadDetails(selected,async()=>{throw Error('Access denied');}),/Access denied/);
});

test('Verified prospect Details honours cancellation before and after its request', async () => {
 let calls=0;const controller=new AbortController();controller.abort();
 await assert.rejects(exported.loadVerifiedLeadDetails({meetingCode:'M'},async()=>{calls++;},controller.signal),{name:'AbortError'});
 assert.equal(calls,0);
 const pending=new AbortController();let finish;
 const request=exported.loadVerifiedLeadDetails({meetingCode:'M'},()=>new Promise(resolve=>{finish=resolve;}),pending.signal);
 pending.abort();finish({meetingCode:'M'});await assert.rejects(request,{name:'AbortError'});
});

test('lead keyword and salesperson use backend VERIFIED search; sparse results hydrate only matching meetings and preserve nested PC answers',async()=>{
 const calls=[],details=[],controller=new AbortController();
 const h=create({scope:()=> 'A',search:async(body,page,size,signal)=>{calls.push({body,page,size,signal});return{content:[{meetingCode:'M1',clientName:'Arpit',leadId:7,assignedEmployeeName:'Rajat'}],totalPages:1};},
 detail:async code=>{details.push(code);return complete(code,{leadId:7,remarks:'Sales note',verification: {meetingCode:code,leadId:7,verificationStatus:'VERIFIED',verifiedBy:'PC2',verifiedAt:'2026-11-26T11:00:00',profession:'DOCTOR',meetingTiming:{hour:9,minute:5}}});}});
 const result=await h.search({keyword:' Arpit ',salesPersonNames:['Rajat']},controller.signal);
 assert.deepEqual(calls[0].body,{keyword:'Arpit',verificationStatus:'VERIFIED',salesPersonName:'Rajat'});assert.equal(calls[0].size,100);assert.equal(calls[0].signal,controller.signal);
 assert.deepEqual(details,['M1']);assert.equal(result[0].verifiedBy,'PC2');assert.equal(result[0].meetingVerificationDate,'2026-11-26T11:00:00');assert.equal(result[0].profession,'DOCTOR');assert.equal(result[0].meetingTiming,'09:05:00');assert.equal(result[0].remarks,'Sales note');
});

test('known unchanged complete rows and matched detail revisions are reused instead of requesting details repeatedly',async()=>{
 let reads=0,session='A';const summary={meetingCode:'M1',clientName:'Arpit',updatedAt:'v1'};
 const h=create({scope:()=> session,search:async()=>({content:[summary],totalPages:1}),detail:async()=>{reads++;return complete('M1',{updatedAt:'v1'});}});
 await h.search({keyword:'Arpit'},undefined,[complete('M1',{updatedAt:'v1'})]);assert.equal(reads,0);
 await h.search({keyword:'Arp'});assert.equal(reads,0);
 summary.updatedAt='v2';await h.search({keyword:'Arpit'});assert.equal(reads,1);
 session='B';await h.search({keyword:'Arpit'});assert.equal(reads,2);
});

test('multi-select salesperson filters use OR requests, process every page, deduplicate and cap search concurrency at three',async()=>{
 let active=0,peak=0;const calls=[];
 const h=create({scope:()=> 'A',search:async(body,page,size)=>{calls.push([body.salesPersonName,page]);peak=Math.max(peak,++active);await flush();active--;return{content:[complete(page===0?'SHARED':body.salesPersonName+'-'+page)],totalPages:4};},detail:async()=>{throw Error('Unnecessary details');}});
 const result=await h.search({salesPersonNames:['Rajat','Ameet','Rajat']});
 assert.equal(calls.length,8);assert.equal(result.length,7);assert.equal(peak,3);assert.equal(result.filter(row=>row.meetingCode==='SHARED').length,1);
});

test('rejected/pending records are excluded and identity conflicts cannot autofill another lead',async()=>{
 const h=create({scope:()=> 'A',search:async()=>({content:[{meetingCode:'REJECTED',verificationStatus:'REJECTED'},{meetingCode:'CHANGED',verificationStatus:'VERIFIED'}],totalPages:1}),detail:async code=>{assert.equal(code,'CHANGED');return complete(code,{verification:{verificationStatus:'REJECTED'}});}});
 assert.deepEqual(await h.search({keyword:'Arpit'}),[]);
 const bad=create({scope:()=> 'A',search:async()=>({content:[{meetingCode:'M1',leadId:1}],totalPages:1}),detail:async()=>complete('OTHER',{leadId:2})});
 await assert.rejects(bad.search({keyword:'Arpit'}),/identity mismatch/);
});

test('cancelled searches and account changes cannot return obsolete results; malformed pages are errors, not zero matches',async()=>{
 let release,scope='A';const h=create({scope:()=>scope,search:()=>new Promise(done=>{release=done;}),detail:async()=>{throw Error('Must not request details');}});
 const controller=new AbortController(),pending=h.search({keyword:'Arpit'},controller.signal);await flush();controller.abort();release({content:[],totalPages:1});await assert.rejects(pending,error=>error.name==='AbortError');
 const old=h.search({keyword:'Arpit'});await flush();scope='B';release({content:[],totalPages:1});await assert.rejects(old,error=>error.name==='AbortError');
 const malformed=create({scope:()=> 'A',search:async()=>({totalPages:2}),detail:async()=>undefined});await assert.rejects(malformed.search({keyword:'Arpit'}),/incomplete/);
});


test('undefined verifier metadata triggers detail fallback, and an unchanged fetched partial detail is not repeatedly requested',async()=>{
 let reads=0;const summary=complete('M1',{verifiedBy:undefined,verifiedAt:undefined});
 const h=create({scope:()=> 'A',search:async()=>({content:[summary],totalPages:1}),detail:async()=>{reads++;return complete('M1');}});
 const result=await h.search({keyword:'Arpit'});assert.equal(reads,1);assert.equal(result[0].verifiedBy,'PC1');
 await h.search({keyword:'Arp'});assert.equal(reads,1);
});
