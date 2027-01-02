const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const output = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/verifiedLeadSearch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const exported={};new Function('exports',output)(exported);
const create=exported.createVerifiedLeadSearch;
const flush=()=>new Promise(done=>setImmediate(done));
const complete=(code,more={})=>({meetingCode:code,clientName:'Arpit',mobileNumber:'9999999999',employeeName:'Rajat',employeeCode:'RG1108',meetingDate:'2026-11-24',nextMeetingDate:null,meetingConducted:'CONDUCTED',aloneWith:'SELF',leadStatus:'WORK_IN_PROGRESS',verifiedBy:'PC1',verifiedAt:'2026-11-25T10:00:00',verificationStatus:'VERIFIED',...more});

test('verified lead cards retain supplied lead status without inventing missing status', () => {
 assert.equal(exported.normalizeVerifiedLeadRecord({verification:{leadStatus:'WORK_IN_PROGRESS'}}).leadStatus,'WORK_IN_PROGRESS');
 assert.equal(exported.normalizeVerifiedLeadRecord({leadStatus:'CONVERTED_CLIENT',verification:{leadStatus:'WORK_IN_PROGRESS'}}).leadStatus,'CONVERTED_CLIENT');
 assert.equal(exported.normalizeVerifiedLeadRecord({verification:{verificationStatus:'VERIFIED'}}).leadStatus,undefined);
});

test('PC verification Joined answer overrides the original lead meeting value', () => {
 const record=exported.normalizeVerifiedLeadRecord(complete('M1',{
  aloneWith:'SELF',
  meetingWith:'SELF',
  verification:{verificationStatus:'VERIFIED',meetingWith:'SOMEONE_ELSE'},
 }));
 assert.equal(record.aloneWith,'SOMEONE');
 assert.equal(record.meetingWith,'SOMEONE_ELSE');

 const canonical=exported.normalizeVerifiedLeadRecord(complete('M2',{
  aloneWith:'SELF',
  verification:{verificationStatus:'VERIFIED',aloneWith:'SELF',meetingWith:'SOMEONE_ELSE'},
 }));
 assert.equal(canonical.aloneWith,'SELF');
});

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

test('lead keyword and salesperson use backend VERIFIED search without hydrating sparse results',async()=>{
 const calls=[],details=[],controller=new AbortController();
 const h=create({scope:()=> 'A',search:async(body,page,size,signal)=>{calls.push({body,page,size,signal});return{content:[{meetingCode:'M1',clientName:'Arpit',leadId:7,assignedEmployeeName:'Rajat'}],totalPages:1};},
 detail:async code=>{details.push(code);return complete(code,{leadId:7,remarks:'Sales note',verification: {meetingCode:code,leadId:7,verificationStatus:'VERIFIED',verifiedBy:'PC2',verifiedAt:'2026-11-26T11:00:00',profession:'DOCTOR',meetingTiming:{hour:9,minute:5}}});}});
 const result=await h.search({keyword:' Arpit ',salesPersonNames:['Rajat']},controller.signal);
 assert.deepEqual(calls[0].body,{keyword:'Arpit',verificationStatus:'VERIFIED',salesPersonName:'Rajat'});assert.equal(calls[0].size,100);assert.equal(calls[0].signal,controller.signal);
 assert.deepEqual(details,[]);assert.equal(result[0].meetingCode,'M1');assert.equal(result[0].employeeName,'Rajat');assert.equal(result[0].leadId,7);
 assert.equal(result[0].verifiedBy,undefined);assert.equal(result[0].meetingTiming,undefined);
});

test('single-day meeting filter uses the date endpoint and keeps only verified leads',async()=>{
 const searches=[],dates=[];
 const h=create({scope:()=> 'A',search:async(body,page,size)=>{searches.push({body,page,size});return{content:[],totalPages:1};},
  searchByDate:async(date,signal)=>{dates.push([date,signal]);return[complete('M1'),complete('P1',{verificationStatus:'PENDING'}),complete('R1',{verification:{verificationStatus:'REJECTED'}})];},
  detail:async()=>{throw Error('Search must not load details');}});
 const result=await h.search({meetingDate:'range:2026-11-13,2026-11-13'});
 assert.deepEqual(dates,[['2026-11-13',undefined]]);
 assert.deepEqual(searches,[]);
 assert.deepEqual(result.map(row=>row.meetingCode),['M1']);
});

test('multi-day meeting ranges do not send unsupported date bounds to the paginated search API',async()=>{
 const calls=[];
 const h=create({scope:()=> 'A',search:async(body,page,size)=>{calls.push({body,page,size});return{content:[complete('M1')],totalPages:1};},
  searchByDate:async()=>{throw Error('Multi-day ranges must not fan out into per-day calls');},detail:async()=>{throw Error('Search must not load details');}});
 await h.search({meetingDate:'range:2026-11-01,2026-11-30'});
 assert.deepEqual(calls,[{body:{verificationStatus:'VERIFIED'},page:0,size:100}]);
});

test('search never fetches details after revision or session changes and does not restore stale known answers',async()=>{
 let reads=0,session='A';const summary={meetingCode:'M1',clientName:'Arpit',updatedAt:'v1'};
 const h=create({scope:()=> session,search:async()=>({content:[summary],totalPages:1}),detail:async()=>{reads++;return complete('M1',{updatedAt:'v1'});}});
 await h.search({keyword:'Arpit'},undefined,[complete('M1',{updatedAt:'v1'})]);assert.equal(reads,0);
 await h.search({keyword:'Arp'});assert.equal(reads,0);
 summary.updatedAt='v2';const updated=await h.search({keyword:'Arpit'});assert.equal(reads,0);assert.equal(updated[0].verifiedBy,undefined);
 session='B';await h.search({keyword:'Arpit'});assert.equal(reads,0);
});

test('multi-select salesperson filters use OR requests, process every page, deduplicate and cap search concurrency at three',async()=>{
 let active=0,peak=0;const calls=[];
 const h=create({scope:()=> 'A',search:async(body,page,size)=>{calls.push([body.salesPersonName,page]);peak=Math.max(peak,++active);await flush();active--;return{content:[complete(page===0?'SHARED':body.salesPersonName+'-'+page)],totalPages:4};},detail:async()=>{throw Error('Unnecessary details');}});
 const result=await h.search({salesPersonNames:['Rajat','Ameet','Rajat']});
 assert.equal(calls.length,8);assert.equal(result.length,7);assert.equal(peak,3);assert.equal(result.filter(row=>row.meetingCode==='SHARED').length,1);
});

test('rejected/pending records and nested rejected verification responses are excluded without details',async()=>{
 const h=create({scope:()=> 'A',search:async()=>({content:[{meetingCode:'REJECTED',verificationStatus:'REJECTED'},{meetingCode:'CHANGED',verificationStatus:'VERIFIED',verification:{verificationStatus:'REJECTED'}}],totalPages:1}),detail:async()=>{throw Error('No details during search');}});
 assert.deepEqual(await h.search({keyword:'Arpit'}),[]);
 const bad=create({scope:()=> 'A',search:async()=>({content:[{meetingCode:'M1',leadId:1,verification:{meetingCode:'OTHER',leadId:2}}],totalPages:1}),detail:async()=>{throw Error('No details during search');}});
 await assert.rejects(bad.search({keyword:'Arpit'}),/identity mismatch/);
});

test('cancelled searches and account changes cannot return obsolete results; malformed pages are errors, not zero matches',async()=>{
 let release,scope='A';const h=create({scope:()=>scope,search:()=>new Promise(done=>{release=done;}),detail:async()=>{throw Error('Must not request details');}});
 const controller=new AbortController(),pending=h.search({keyword:'Arpit'},controller.signal);await flush();controller.abort();release({content:[],totalPages:1});await assert.rejects(pending,error=>error.name==='AbortError');
 const old=h.search({keyword:'Arpit'});await flush();scope='B';release({content:[],totalPages:1});await assert.rejects(old,error=>error.name==='AbortError');
 const malformed=create({scope:()=> 'A',search:async()=>({totalPages:2}),detail:async()=>undefined});await assert.rejects(malformed.search({keyword:'Arpit'}),/incomplete/);
});


test('undefined verifier metadata stays unknown without any detail fallback',async()=>{
 let reads=0;const summary=complete('M1',{verifiedBy:undefined,verifiedAt:undefined});
 const h=create({scope:()=> 'A',search:async()=>({content:[summary],totalPages:1}),detail:async()=>{reads++;return complete('M1');}});
 const result=await h.search({keyword:'Arpit'});assert.equal(reads,0);assert.equal(result[0].verifiedBy,undefined);
 await h.search({keyword:'Arp'});assert.equal(reads,0);
});


test('same-day range reconciles missing statuses against one verified list without individual details',async()=>{
 let lists=0;const calls=[];
 const rows=[{meetingCode:'V1',leadId:1,meetingDate:'2026-12-01'},
  {meetingCode:'P1',leadId:2,meetingDate:'2026-12-01'},
  {meetingCode:'R1',leadId:3,meetingDate:'2026-12-01',verificationStatus:'REJECTED'},
  {meetingCode:'V1',leadId:1,meetingDate:'2026-12-01'}];
 const h=create({scope:()=> 'A',search:async()=>assert.fail('No paginated search needed'),searchByDate:async date=>{calls.push(date);return rows;},
  verified:async()=>{lists++;return[{meetingCode:'V1',leadId:1},{meetingCode:'R1',leadId:3,verificationStatus:'VERIFIED'}];}});
 const result=await h.search({meetingDate:'range:2026-12-01,2026-12-01'});
 assert.deepEqual(calls,['2026-12-01']);assert.equal(lists,1);
 assert.deepEqual(result.map(row=>row.meetingCode),['V1']);assert.equal(result[0].verificationStatus,'VERIFIED');
});

test('single-day missing-status reconciliation fails safely on identity mismatch or verified-list failure',async()=>{
 for(const verified of [async()=>[{meetingCode:'V1',leadId:2}],async()=>{throw Error('HTTP 403');}]){
  const h=create({scope:()=> 'A',search:async()=>assert.fail('No search'),searchByDate:async()=>[{meetingCode:'V1',leadId:1}],verified});
  await assert.rejects(h.search({meetingDate:'2026-12-01'}),/identity mismatch|HTTP 403/);
 }
});

test('single-day reconciliation supports the existing paginated VERIFIED search when no bulk reader is provided',async()=>{
 const calls=[];const h=create({scope:()=> 'A',searchByDate:async()=>[{meetingCode:'V2'}],search:async(body,page,size)=>{
 calls.push([body,page,size]);return{content:[{meetingCode:'V'+(page+1)}],totalPages:2};
 }});
 assert.deepEqual((await h.search({meetingDate:'2026-12-01'})).map(row=>row.meetingCode),['V2']);
 assert.deepEqual(calls.map(call=>call[1]),[0,1]);assert.ok(calls.every(call=>call[0].verificationStatus==='VERIFIED'&&call[2]===100));
});

test('cancelled or obsolete same-day lookups cannot publish results after verification reconciliation',async()=>{
 const controller=new AbortController();let release;const gate=new Promise(resolve=>{release=resolve;});
 const h=create({scope:()=> 'A',search:async()=>assert.fail('No search'),searchByDate:async()=>[{meetingCode:'V1'}],verified:async()=>gate});
 const request=h.search({meetingDate:'2026-12-01'},controller.signal);
 const rejected=assert.rejects(request,{name:'AbortError'});
 await new Promise(resolve=>setImmediate(resolve));controller.abort();release([{meetingCode:'V1'}]);await rejected;
 let scope='A';
 const changed=create({scope:()=>scope,search:async()=>assert.fail('No search'),searchByDate:async()=>[{meetingCode:'V1'}],verified:async()=>{scope='B';return[{meetingCode:'V1'}];}});
 await assert.rejects(changed.search({meetingDate:'2026-12-01'}),{name:'AbortError'});
});
