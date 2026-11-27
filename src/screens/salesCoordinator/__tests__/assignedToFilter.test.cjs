const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve('src/screens/salesCoordinator');
const cache=new Map();let unexpectedDetails=0;
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file);
 const ex={};cache.set(file,ex);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports',code)(name=>{
  if(name.endsWith('/api/clientMeeting'))return{clientMeetingApi:{getMeeting:async()=>{unexpectedDetails++;throw Error('Unexpected client detail');},getProfile:async()=>{throw Error('Unexpected profile');}}};
  if(name.endsWith('/api/meeting'))return{meetingApi:{}};
  if(name.endsWith('/api/lead'))return{leadApi:{}};
  if(name.endsWith('/api/leadSearch'))return{leadSearchApi:{}};
  return name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name);
 },ex);return ex;
}
const {createVerifiedMeetingPager:create}=load(path.join(root,'verifiedMeetingPaging.ts'));
const {createVerifiedLeadSearch}=load(path.join(root,'verifiedLeadSearch.ts'));
const {searchClientVerifications}=load(path.join(root,'clientVerificationSearch.ts'));
const {loadVerifiedClientSearchRecords}=load(path.join(root,'coordinatorData.ts'));
const {filterMeetingRecords}=load(path.join(root,'coordinatorFilters.ts'));
const {matchesVerifiedMeetingSearch}=load(path.join(root,'verifiedMeetingSearch.ts'));
const {loadVerifiedSummaryExport,verifiedSummaryExportRows}=load(path.join(root,'verifiedSummaryExport.ts'));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const selected=(name,search='',other={})=>({key:JSON.stringify([name,search,other]),search,clientFilters:{employeeName:name,...other},
 matches:records=>filterMeetingRecords(records.filter(row=>matchesVerifiedMeetingSearch(row,search)),{employeeName:name,...other})});
const lead=(name,i,role='SM')=>({meetingCode:'L'+i,clientName:'Client '+i,employeeName:name,assignedEmployeeName:name,employeeCode:role+'1',employeeRole:role,
 mobileNumber:'9000000000',meetingDate:'2026-11-20',nextMeetingDate:null,meetingConducted:'CONDUCTED',aloneWith:'SELF',leadStatus:'WORK_IN_PROGRESS',verifiedBy:'PC',verifiedAt:'2026-11-21',verificationStatus:'VERIFIED'});
const client=(name,i,role='RM')=>({meetingCode:'C'+i,clientId:i,clientCode:'CLIENT'+i,clientName:'Client '+i,assignedEmployeeName:name,assignedEmployeeCode:role+'1',employeeRole:role,
 clientMobileNumber:'9000000000',meetingDate:'2026-11-20',nextFollowupDate:null,meetingConducted:'CONDUCTED',aloneWith:'SELF',meetingMode:'PHONE',verificationStatus:'VERIFIED'});
function harness(leads,clients){
 const requests={leads:[],clients:[]};let scope='A',details=0;
 const leadSearch=createVerifiedLeadSearch({scope:()=>scope,detail:async()=>{details++;throw Error('Complete matched summary must not hydrate');},search:async(body,page,size)=>{
  requests.leads.push({body,page,size});assert.ok(body.salesPersonName);assert.equal(body.verificationStatus,'VERIFIED');
  const records=leads.filter(row=>row.employeeName===body.salesPersonName);
  return{content:records.slice(page*size,(page+1)*size),totalPages:Math.ceil(records.length/size),totalElements:records.length};
 }});
 const clientRead=async(body,page,size)=>{
  requests.clients.push({body,page,size});assert.ok(body.employeeName);assert.equal(body.verificationStatus,'VERIFIED');
  const records=clients.filter(row=>row.assignedEmployeeName===body.employeeName);
  return{content:records.slice(page*size,(page+1)*size),totalPages:Math.ceil(records.length/size),totalElements:records.length};
 };
 const pager=create({scope:()=>scope,fetchLeads:async()=>{throw Error('No full Lead catalog');},fetchClients:async()=>{throw Error('No full Client catalog');},hydrate:async()=>{throw Error('No table rehydration');},
  searchLeads:leadSearch.search,searchClients:async(keyword,filters,signal)=>loadVerifiedClientSearchRecords(await searchClientVerifications(clientRead,keyword,filters,signal),signal),onClear:leadSearch.clear});
 return{pager,requests,details:()=>details,clientRead,setScope:value=>{scope=value;}};
}
test('opening Assigned To loads employee names without downloading any meeting catalog',async()=>{
 const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
 const snippet=source.slice(source.indexOf('  const loadVerifiedAssignedEmployeeNames ='),source.indexOf('  const invalidateVerifiedSnapshot ='));
 assert.doesNotMatch(snippet,/getFilterCatalog|getCatalog|fetchLeadPage|loadAll/);
 let calls=0;const updates=[];
 const ctx={useCallback:fn=>fn,verifiedMeetingsRef:{current:[lead('Historical Employee',1),client('Divya Gupta',1)]},crmAssignmentApi:{getTargets:async publish=>{
  calls++;publish([{fullName:'Vikram Aggrawal'}]);return[{fullName:'Vikram Aggrawal'},{fullName:'Divya Gupta'}];
 }}};
 const compiled=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 const run=new Function('ctx','with(ctx){'+compiled+';return loadVerifiedAssignedEmployeeNames;}')(ctx);
 assert.deepEqual(await run(names=>updates.push(names)),['Vikram Aggrawal','Divya Gupta','Historical Employee']);
 assert.equal(calls,1);assert.deepEqual(updates,[['Vikram Aggrawal']]);
});
test('Assigned To sends documented names for SM, RM and SC and does not hydrate complete responses',async()=>{
 for(const [name,role] of [['Rajat Gupta','SM'],['Vikram Aggrawal','RM'],['Divya Gupta','SC']]){
  const h=harness([lead(name,1,role),lead('Unselected',2)],[client(name,1,role),client('Unselected',2)]);
  const result=await h.pager.getPage(0,undefined,undefined,selected(name));
  assert.deepEqual(result.records.map(row=>row.meetingCode),['L1','C1']);assert.equal(result.total,2);
  assert.equal(h.requests.leads[0].body.salesPersonName,name);assert.equal(h.requests.clients[0].body.employeeName,name);
  assert.equal(h.requests.leads[0].body.salesPersonId,undefined);assert.equal(h.requests.clients[0].body.employeeCode,undefined);
  assert.equal(h.details(),0);assert.equal(unexpectedDetails,0);
 }
});
test('all matching source pages form exact cross-source boundaries, totals and cache across navigation',async()=>{
 const h=harness(Array.from({length:130},(_,i)=>lead('Rajat Gupta',i)),Array.from({length:125},(_,i)=>client('Rajat Gupta',i)));
 const filter=selected('Rajat Gupta');
 const first=await h.pager.getPage(0,undefined,undefined,filter),second=await h.pager.getPage(1,undefined,undefined,filter),last=await h.pager.getPage(2,undefined,undefined,filter);
 assert.equal(first.total,255);assert.equal(second.total,255);assert.equal(last.total,255);
 assert.deepEqual(second.records.map(row=>row.meetingCode),[...Array.from({length:30},(_,i)=>'L'+(100+i)),...Array.from({length:70},(_,i)=>'C'+i)]);
 assert.equal(last.records.length,55);
 assert.equal(new Set([...first.records,...second.records,...last.records].map(row=>(row.isClientMeeting?'client:':'lead:')+row.meetingCode)).size,255);
 assert.deepEqual(h.requests.leads.map(row=>row.page),[0,1]);assert.deepEqual(h.requests.clients.map(row=>row.page),[0,1]);
 await h.pager.getPage(0,undefined,undefined,filter);assert.equal(h.requests.leads.length,2);assert.equal(h.requests.clients.length,2);
});
test('multi-select is OR within Assigned To, intersects keyword and other filters, and deduplicates source identities',async()=>{
 const name='Rajat Gupta|Vikram Aggrawal';const shared=lead('Rajat Gupta',1);
 const h=harness([shared,{...shared,employeeName:'Vikram Aggrawal'},lead('Vikram Aggrawal',2,'RM')],[client('Rajat Gupta',1),client('Vikram Aggrawal',2)]);
 const result=await h.pager.getPage(0,undefined,undefined,selected(name,'backend employee keyword',{meetingConducted:'CONDUCTED',meetingDate:'range:2026-11-01,2026-11-30'}));
 assert.deepEqual(result.records.map(row=>row.meetingCode),['L1','L2','C1','C2']);assert.equal(result.total,4);
 assert.ok(h.requests.leads.every(row=>row.body.keyword==='backend employee keyword'));
 assert.ok(h.requests.clients.every(row=>row.body.keyword==='backend employee keyword'&&row.body.fromDate==='2026-11-01'&&row.body.toDate==='2026-11-30'));
});
test('duplicate filter requests share work; cancelling one consumer leaves the other valid',async()=>{
 let release,leadCalls=0,clientCalls=0,sharedSignal;
 const blocked=new Promise(resolve=>{release=resolve;});
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:[]}),hydrate:async rows=>rows,
  searchLeads:async(query,signal)=>{leadCalls++;sharedSignal=signal;await blocked;return[lead('Rajat Gupta',1)];},searchClients:async()=>{clientCalls++;await blocked;return[];}});
 const a=new AbortController(),b=new AbortController(),filter=selected('Rajat Gupta');
 const first=pager.getPage(0,a.signal,undefined,filter),second=pager.getPage(1,b.signal,undefined,filter);
 await flush();const rejected=assert.rejects(first,{name:'AbortError'});a.abort();await rejected;assert.equal(sharedSignal.aborted,false);
 release();assert.equal((await second).total,1);assert.equal(leadCalls,1);assert.equal(clientCalls,1);
});
test('clearing Assigned To restores normal pagination without reusing the filtered total',async()=>{
 let normal=0;
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchLeadPage:async()=>{normal++;return{content:[lead('Other',1)],totalElements:1,totalPages:1};},fetchClients:async()=>({content:[],totalElements:0,totalPages:0}),hydrate:async rows=>rows,
  searchLeads:async()=>[lead('Rajat Gupta',2),lead('Rajat Gupta',3)],searchClients:async()=>[]});
 assert.equal((await pager.getPage(0,undefined,undefined,selected('Rajat Gupta'))).total,2);
 const result=await pager.getPage(0);assert.equal(normal,1);assert.equal(result.total,1);assert.equal(result.records[0].employeeName,'Other');
});
test('failed source cancels remaining work, never caches a partial result, and retry can succeed',async()=>{
 let fail=true,signal;
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:[]}),hydrate:async rows=>rows,
  searchLeads:async(query,current)=>{signal=current;return[lead('Rajat Gupta',1)];},searchClients:async()=>{if(fail)throw Error('HTTP 403');return[];}});
 await assert.rejects(pager.getPage(0,undefined,undefined,selected('Rajat Gupta')),/HTTP 403/);assert.equal(signal.aborted,true);
 fail=false;assert.equal((await pager.getPage(0,undefined,undefined,selected('Rajat Gupta'))).total,1);
});
test('manual invalidation and account switching discard Assigned To caches and obsolete requests',async()=>{
 const h=harness([lead('Rajat Gupta',1)],[]),filter=selected('Rajat Gupta');
 await h.pager.getPage(0,undefined,undefined,filter);h.pager.clear();await h.pager.getPage(0,undefined,undefined,filter);
 h.setScope('B');await h.pager.getPage(0,undefined,undefined,filter);assert.equal(h.requests.leads.length,3);
 let release;const blocked=new Promise(resolve=>{release=resolve;});
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:[]}),hydrate:async rows=>rows,searchLeads:async()=>{await blocked;return[lead('Rajat Gupta',1)];},searchClients:async()=>[]});
 const old=pager.getPage(0,undefined,undefined,filter);await flush();pager.clear();release();await assert.rejects(old,{name:'AbortError'});
});
test('existing four-column export retains every Assigned To match beyond the visible page',async()=>{
 const leads=Array.from({length:135},(_,i)=>lead('Rajat Gupta',i)),clients=Array.from({length:120},(_,i)=>client('Rajat Gupta',i));
 const h=harness(leads,clients);const filtered=selected('Rajat Gupta');
 const page=await h.pager.getPage(0,undefined,undefined,filtered);assert.equal(page.records.length,100);
 const exported=await loadVerifiedSummaryExport({scope:()=> 'A',leads:async()=>[...leads,lead('Other',999)],leadSearch:async()=>{throw Error('No keyword');},clients:(keyword,filters,signal)=>searchClientVerifications(h.clientRead,keyword,filters,signal)},
  {search:'',filters:{employeeName:'Rajat Gupta'}},new AbortController().signal);
 assert.equal(exported.length,255);assert.ok(verifiedSummaryExportRows(exported).every(row=>row.length===4&&row[1]==='Rajat Gupta'));
});
