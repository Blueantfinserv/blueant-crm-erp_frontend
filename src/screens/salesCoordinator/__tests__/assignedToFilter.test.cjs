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
const {createAssignedClientVerificationSearch}=load(path.join(root,'assignedClientVerificationSearch.ts'));
const {loadVerifiedClientSearchRecords}=load(path.join(root,'coordinatorData.ts'));
const {filterMeetingRecords}=load(path.join(root,'coordinatorFilters.ts'));
const {matchesVerifiedMeetingSearch}=load(path.join(root,'verifiedMeetingSearch.ts'));
const {loadVerifiedSummaryExport,verifiedSummaryExportRows,VERIFIED_SUMMARY_EXPORT_HEADERS}=load(path.join(root,'verifiedSummaryExport.ts'));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const selected=(name,search='',other={})=>({key:JSON.stringify([name,search,other]),search,clientFilters:{employeeName:name,...other},
 matches:records=>filterMeetingRecords(records.filter(row=>matchesVerifiedMeetingSearch(row,search)),{employeeName:name,...other})});
const lead=(name,i,role='SM')=>({meetingCode:'L'+i,clientName:'Client '+i,employeeName:name,assignedEmployeeName:name,employeeCode:role+'1',employeeRole:role,
 mobileNumber:'9000000000',meetingDate:'2026-11-20',nextMeetingDate:null,meetingConducted:'CONDUCTED',aloneWith:'SELF',leadStatus:'WORK_IN_PROGRESS',verifiedBy:'PC',verifiedAt:'2026-11-21',verificationStatus:'VERIFIED'});
const client=(name,i,role='RM')=>({meetingCode:'C'+i,clientId:i,clientCode:'CLIENT'+i,clientName:'Client '+i,assignedEmployeeName:name,assignedEmployeeCode:role+'1',employeeRole:role,
 clientMobileNumber:'9000000000',meetingDate:'2026-11-20',nextFollowupDate:null,meetingConducted:'CONDUCTED',aloneWith:'SELF',meetingMode:'PHONE',verificationStatus:'VERIFIED'});

test('reported empty AP2605 search recovers Avesh and SC rows from normal Verified pages, preserving paging and export',async()=>{
 let scope='A',listCalls=0,searchCalls=0,active=0,peak=0;
 const entries=[...Array.from({length:120},(_,i)=>({...client('Avesh Prajapati',i),assignedEmployeeCode:'HISTORICAL-RM'})),
  ...Array.from({length:90},(_,i)=>client('Divya Gupta',200+i,'SC')),...Array.from({length:791},(_,i)=>client('Other employee',400+i))];
 const fallback=createAssignedClientVerificationSearch({scope:()=>scope,
  searchPage:async()=>{searchCalls++;return{content:[],totalElements:0,totalPages:0};},
  verifiedPage:async(page,size)=>{listCalls++;assert.equal(size,1000);peak=Math.max(peak,++active);await flush();active--;return{content:entries.slice(page*size,(page+1)*size),totalElements:entries.length,totalPages:3};}});
 const employees=[{fullName:'Avesh Prajapati',employeeCode:'AP2605'},{fullName:'Divya Gupta',employeeCode:'SC1'}];
 const searchClients=async(keyword,filters,signal)=>loadVerifiedClientSearchRecords(await fallback.search(keyword,filters,signal,employees),signal);
 const pager=create({scope:()=>scope,fetchLeads:async()=>[],fetchClients:async()=>{throw Error('No separate catalog');},hydrate:async()=>{throw Error('No details');},searchLeads:async()=>[],searchClients,onClear:fallback.clear});
 const filter=selected('Avesh Prajapati'),first=await pager.getPage(0,undefined,undefined,filter),last=await pager.getPage(1,undefined,undefined,filter);
 assert.equal(first.total,120);assert.equal(first.records.length,100);assert.equal(last.records.length,20);assert.equal(listCalls,3);assert.ok(peak<=3);
 const searchesBefore=searchCalls;
 const sc=await pager.getPage(0,undefined,undefined,selected('Divya Gupta'));assert.equal(sc.total,90);assert.equal(listCalls,3);assert.equal(searchCalls,searchesBefore);
 const multi=await pager.getPage(2,undefined,undefined,selected('Avesh Prajapati|Divya Gupta'));assert.equal(multi.total,210);assert.equal(multi.records.length,10);
 const exported=await loadVerifiedSummaryExport({scope:()=>scope,leads:async()=>[],leadSearch:async()=>{throw Error('No keyword');},clients:(query,filters,signal)=>fallback.search(query,filters,signal,employees)},
  {search:'',filters:{employeeName:'Avesh Prajapati|Divya Gupta'}},new AbortController().signal);
 assert.equal(exported.length,210);assert.equal(listCalls,3);assert.equal(unexpectedDetails,0);
 assert.equal((await fallback.search('No such client',{employeeName:'Avesh Prajapati'},undefined,employees)).length,0);
 assert.equal((await fallback.search('',{employeeName:'Avesh Prajapati',meetingConducted:'NOT_CONDUCTED'},undefined,employees)).length,0);
 pager.clear();await pager.getPage(0,undefined,undefined,filter);assert.equal(listCalls,6);
 scope='B';await pager.getPage(0,undefined,undefined,filter);assert.equal(listCalls,9);
});

test('Assigned To uses the verified list directly and never converts failures or cancellation into zero results',async()=>{
 let listCalls=0,searchCalls=0;
 const success=createAssignedClientVerificationSearch({scope:()=> 'A',searchPage:async()=>{searchCalls++;throw Error('Assigned To search endpoint must not be used');},
  verifiedPage:async()=>{listCalls++;return{content:[client('Divya Gupta',1,'SC')],totalPages:1,totalElements:1};}});
 assert.equal((await success.search('',{employeeName:'Divya Gupta'})).length,1);assert.equal(listCalls,1);assert.equal(searchCalls,0);
 const denied=createAssignedClientVerificationSearch({scope:()=> 'A',searchPage:async()=>{throw Error('HTTP 403');},verifiedPage:async()=>{listCalls++;return{content:[]};}});
 await assert.rejects(denied.search('',{}),/403/);assert.equal(listCalls,1);
 const failed=createAssignedClientVerificationSearch({scope:()=> 'A',searchPage:async()=>({content:[],totalPages:0}),verifiedPage:async()=>{throw Error('HTTP 429');}});
 await assert.rejects(failed.search('',{employeeName:'Divya Gupta'}),/429/);
 const partial=createAssignedClientVerificationSearch({scope:()=> 'A',searchPage:async()=>({content:[],totalPages:0}),verifiedPage:async()=>({content:[client('Divya Gupta',1)],totalPages:1,totalElements:2})});
 await assert.rejects(partial.search('',{employeeName:'Divya Gupta'}),/incomplete/);
 const controller=new AbortController();let release;
 const obsolete=createAssignedClientVerificationSearch({scope:()=> 'A',searchPage:async()=>({content:[],totalPages:0}),verifiedPage:()=>new Promise(resolve=>{release=resolve;})});
 const pending=obsolete.search('',{employeeName:'Divya Gupta'},controller.signal);await flush();controller.abort();release({content:[client('Divya Gupta',1)],totalPages:1});await assert.rejects(pending,{name:'AbortError'});
});

test('Assigned To skips ineffective name/code searches and locally filters the verified list',async()=>{
 const name='Avesh Prajapati',employees=[{fullName:name,employeeCode:'AP2605'}];
 const filters={employeeName:name};let listCalls=0,searchCalls=0;
 const fallback=createAssignedClientVerificationSearch({
  scope:()=> 'A',
  searchPage:async()=>{searchCalls++;throw Error('Ineffective employee search must be skipped');},
  verifiedPage:async(page,size)=>{
   listCalls++;assert.equal(size,1000);
   const entries=[client(name,1,'RM'),client('Monika Soni',2,'SC')];
   return{content:entries.slice(page*size,(page+1)*size),totalElements:entries.length,totalPages:1};
  },
 });
 const records=await fallback.search('',filters,undefined,employees);
 assert.equal(searchCalls,0);assert.equal(records.length,1);assert.equal(records[0].assignedEmployeeName,name);assert.equal(listCalls,1);
});

test('sparse Verified list, page navigation and Assigned To search never request individual Lead/Client details or profiles',async()=>{
 const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
 assert.match(source,/mapClients: \(entries, signal\) => loadVerifiedClientSearchRecords\(entries, signal\)/);
 let detailCalls=0;
 const leads=Array.from({length:101},(_,i)=>({meetingCode:'L'+i,leadId:i,assignedEmployeeName:'Atul',clientName:'Lead '+i}));
 const clients=[{meetingCode:'C1',clientId:7,clientCode:'CLIENT7',assignedEmployeeName:'Atul Kumar',clientName:'Client'}];
 const search=createVerifiedLeadSearch({scope:()=> 'A',search:async(_,page,size)=>({content:leads.slice(page*size,(page+1)*size),totalPages:2,totalElements:101}),detail:async()=>{detailCalls++;throw Error('No list details');}});
 const pager=create({scope:()=> 'A',fetchLeads:async()=>leads,
  fetchLeadPage:async(page,size)=>({content:leads.slice(page*size,(page+1)*size),totalPages:2,totalElements:101}),
  fetchClients:async()=>({content:clients,totalPages:1,totalElements:1}),hydrate:loadVerifiedClientSearchRecords,
  searchLeads:search.search,searchClients:async()=>loadVerifiedClientSearchRecords(clients)});
 const first=await pager.getPage(0),second=await pager.getPage(1);
 assert.equal(first.total,102);assert.deepEqual(second.records.map(row=>row.meetingCode),['L100','C1']);
 const filtered=await pager.getPage(1,undefined,undefined,selected('Atul Kumar'));
 assert.equal(filtered.total,102);assert.deepEqual(filtered.records.map(row=>row.meetingCode),['L100','C1']);
 assert.equal(detailCalls,0);assert.equal(unexpectedDetails,0);
 const entries=await loadVerifiedClientSearchRecords([{...clients[0],nextFollowupDate:null},{...clients[0],meetingCode:'C2',nextPlanDate:'2026-12-01'}]);
 assert.equal(entries[0].nextMeetingDate,null);assert.equal(entries[1].nextMeetingDate,'2026-12-01');
 assert.equal(entries[0].meetingConducted,undefined);
});

test('one first-name lead query finds SM, RM and SC matches without leaking other employees',async()=>{
 for(const [name,role] of [['Atul Kumar','SM'],['Vikram Aggrawal','RM'],['Divya Gupta','SC']]){
  const first=name.split(' ')[0],calls={lead:[],client:[]};let leadActive=0,leadPeak=0;
  const pageOf=(rows,page,size)=>({content:rows.slice(page*size,(page+1)*size),totalElements:rows.length,totalPages:Math.ceil(rows.length/size)});
  const leadSearch=createVerifiedLeadSearch({scope:()=> 'A',detail:async()=>{throw Error('No hydration');},search:async(body,page,size)=>{
   calls.lead.push({body:{...body},page});
   leadPeak=Math.max(leadPeak,++leadActive);await flush();leadActive--;
   return pageOf(body.salesPersonName===first?Array.from({length:101},(_,i)=>lead(first,i,role)):[],page,size);
  }});
  const clientRead=async(body,page,size)=>{
   calls.client.push({body:{...body},page});
   return pageOf(body.employeeName===first?[client(name,1,role),client(first+' Other',2,role)]:[],page,size);
  };
  const pager=create({scope:()=> 'A',fetchLeads:async()=>{throw Error('No catalog');},fetchClients:async()=>{throw Error('No catalog');},hydrate:async()=>{throw Error('No hydration');},
   searchLeads:leadSearch.search,searchClients:async(keyword,filters,signal)=>loadVerifiedClientSearchRecords(await searchClientVerifications(clientRead,keyword,filters,signal),signal)});
  const filter=selected(name),one=await pager.getPage(0,undefined,undefined,filter),two=await pager.getPage(1,undefined,undefined,filter);
  assert.equal(one.total,102);assert.deepEqual(two.records.map(row=>row.meetingCode),['L100','C1']);
  assert.deepEqual(calls.lead.map(row=>[row.body.salesPersonName,row.page]),[[first,0],[first,1]]);
  assert.equal(leadPeak,1,'lead search should not issue a speculative full-name request');
  assert.deepEqual(calls.client.map(row=>[row.body.employeeName,row.page]),[[name,0],[first,0]]);
  await pager.getPage(0,undefined,undefined,filter);assert.equal(calls.lead.length,2);assert.equal(calls.client.length,2);
  const exported=await loadVerifiedSummaryExport({scope:()=> 'A',leads:async()=>Array.from({length:101},(_,i)=>lead(first,i,role)),leadSearch:async()=>{throw Error('No keyword');},clients:(keyword,filters,signal)=>searchClientVerifications(clientRead,keyword,filters,signal)},
   {search:'',filters:{employeeName:name}},new AbortController().signal);
  assert.equal(exported.length,102);assert.ok(!exported.some(row=>row.employeeName===first+' Other'));
 }
});
function harness(leads,clients){
 const requests={leads:[],clients:[]};let scope='A',details=0;
 const leadSearch=createVerifiedLeadSearch({scope:()=>scope,detail:async()=>{details++;throw Error('Complete matched summary must not hydrate');},search:async(body,page,size)=>{
  requests.leads.push({body,page,size});assert.ok(body.salesPersonName);assert.equal(body.verificationStatus,'VERIFIED');
  const records=leads.filter(row=>row.employeeName?.split(/\s+/)[0]===body.salesPersonName);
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
test('meeting name option helper resolves full names from the displayed rows',()=>{
 const {meetingFilterOptionValues}=load(path.join(root,'coordinatorUtils.ts'));
 const namesByCode=new Map([['SM1','Abhishek Singh'],['SM2','Aditya Goswami'],['SM3','Harsh Kashyap']]);
 const rows=[lead('Abhishek',1),lead('Aditya',2)].map((row,index)=>({...row,employeeCode:'SM'+(index+1)}));
 assert.deepEqual(meetingFilterOptionValues(rows,'employeeName',namesByCode),['Abhishek Singh','Aditya Goswami']);
});
test('opening Verified Assigned To loads directory names without downloading a meeting catalog',async()=>{
 const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
 const snippet=source.slice(source.indexOf('  const loadVerifiedAssignedEmployeeNames ='),source.indexOf('  const [meetings, setMeetings]'));
 assert.doesNotMatch(snippet,/getFilterCatalog|getCatalog|fetchLeadPage|loadAll/);
 let calls=0;const updates=[];
 const ctx={useCallback:fn=>fn,verifiedMeetingsRef:{current:[lead('Historical Employee',1),client('Divya Gupta',1)]},loadVerifiedEmployeeDirectory:publish=>new Promise(resolve=>{
  calls++;publish([{fullName:'Vikram Aggrawal'}]);resolve([{fullName:'Vikram Aggrawal'},{fullName:'Divya Gupta'}]);
 })};
 const compiled=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 const run=new Function('ctx','with(ctx){'+compiled+';return loadVerifiedAssignedEmployeeNames;}')(ctx);
 assert.deepEqual(await run(names=>updates.push(names)),['Vikram Aggrawal','Divya Gupta','Historical Employee']);
 assert.equal(calls,1);assert.deepEqual(updates,[['Vikram Aggrawal']]);
});

test('RM/SC Assigned To uses one name query across every page, accepts confirmed name variants, and exports all matches',async()=>{
 const employees=[{fullName:'Vikram Aggrawal',employeeCode:'VA0607'},{fullName:'Divya Gupta',employeeCode:'DG1906'}];
 for(const employee of employees){
  const role=employee.employeeCode==='DG1906'?'SC':'RM',calls=[];
  const read=async(body,page,size)=>{
   calls.push({body:{...body},page});
   assert.equal(body.employeeName,employee.fullName);
   const rows=Array.from({length:125},(_,i)=>client(role==='SC'?'Divya  Gupta':'Vikram Agrawal',i,role))
    .map(row=>({...row,assignedEmployeeCode:employee.employeeCode}));
   // Even a backend that accidentally includes a different code cannot make it
   // through the local employee-code match.
   if(page===1)rows.push({...client('Wrong employee',999,role),assignedEmployeeCode:'OTHER'});
   return{content:rows.slice(page*size,(page+1)*size),totalPages:2,totalElements:125};
  };
  const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>{throw Error('No full catalog');},hydrate:async()=>{throw Error('No details');},
   searchLeads:async()=>[],searchClients:async(keyword,filters,signal)=>loadVerifiedClientSearchRecords(await searchClientVerifications(read,keyword,filters,signal,employees),signal)});
  const filter=selected(employee.fullName),first=await pager.getPage(0,undefined,undefined,filter),last=await pager.getPage(1,undefined,undefined,filter);
  assert.equal(first.total,125);assert.equal(last.records.length,25);assert.ok(first.records.every(row=>row.employeeCode===employee.employeeCode));
  assert.deepEqual(calls.map(call=>call.page),[0,1]);await pager.getPage(0,undefined,undefined,filter);assert.equal(calls.length,2);
  const exported=await loadVerifiedSummaryExport({scope:()=> 'A',leads:async()=>[],leadSearch:async()=>{throw Error('No keyword');},clients:(keyword,filters,signal)=>searchClientVerifications(read,keyword,filters,signal,employees)},
   {search:'',filters:{employeeName:employee.fullName}},new AbortController().signal);
  assert.equal(exported.length,125);assert.ok(exported.every(row=>row.employeeCode===employee.employeeCode));
 }
});

test('directory requests share work and reject obsolete account/session results',async()=>{
 const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
 const snippet=source.slice(source.indexOf('  const verifiedEmployeeDirectory ='),source.indexOf('  const verifiedPager ='));
 let scope='A',calls=0,release;
 const targets=[{fullName:'Divya Gupta',employeeCode:'DG1906'}],ctx={employeeDirectoryScope:'A',tab:'today',useRef:()=>({current:{scope:'A',targets:[{fullName:'Old CRM employee',employeeCode:'OLD-CRM'}]}}),useCallback:fn=>fn,useEffect:()=>{},
  SecureStorageService:{getSessionScope:()=>scope},crmAssignmentApi:{getVerificationTargets:async publish=>{calls++;await new Promise(resolve=>{release=resolve;});publish(targets);return targets;}}};
 const compiled=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 const read=new Function('ctx','with(ctx){'+compiled+';return loadVerifiedEmployeeDirectory;}')(ctx);
 const first=read(),second=read();assert.equal(calls,1);release();assert.deepEqual(await first,targets);assert.deepEqual(await second,targets);
 await read();assert.equal(calls,1);
 scope='B';const old=read();scope='C';release();await assert.rejects(old,{name:'AbortError'});
 const current=read();release();assert.deepEqual(await current,targets);assert.equal(calls,3);
});
test('Assigned To sends documented names for SM, RM and SC and does not hydrate complete responses',async()=>{
 for(const [name,role] of [['Rajat Gupta','SM'],['Vikram Aggrawal','RM'],['Divya Gupta','SC']]){
  const h=harness([lead(name,1,role),lead('Unselected',2)],[client(name,1,role),client('Unselected',2)]);
  const result=await h.pager.getPage(0,undefined,undefined,selected(name));
  assert.deepEqual(result.records.map(row=>row.meetingCode),['L1','C1']);assert.equal(result.total,2);
  assert.equal(h.requests.leads[0].body.salesPersonName,name.split(/\s+/)[0]);assert.equal(h.requests.clients[0].body.employeeName,name);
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
test('export retains every Assigned To match beyond the visible page',async()=>{
 const leads=Array.from({length:135},(_,i)=>lead('Rajat Gupta',i)),clients=Array.from({length:120},(_,i)=>client('Rajat Gupta',i));
 const h=harness(leads,clients);const filtered=selected('Rajat Gupta');
 const page=await h.pager.getPage(0,undefined,undefined,filtered);assert.equal(page.records.length,100);
 const exported=await loadVerifiedSummaryExport({scope:()=> 'A',leads:async()=>[...leads,lead('Other',999)],leadSearch:async()=>{throw Error('No keyword');},clients:(keyword,filters,signal)=>searchClientVerifications(h.clientRead,keyword,filters,signal)},
  {search:'',filters:{employeeName:'Rajat Gupta'}},new AbortController().signal);
 assert.equal(exported.length,255);assert.ok(verifiedSummaryExportRows(exported).every(row=>row.length===VERIFIED_SUMMARY_EXPORT_HEADERS.length&&row[1]==='Rajat Gupta'));
});

test('changing Assigned To column filters reuses broad candidates, preserves widening, dates and totals',async()=>{
 let leadReads=0,clientReads=0;
 const records=[
  {...lead('Rajat Gupta',1),aloneWith:'SELF',meetingDate:'2026-12-01'},
  {...lead('Rajat Gupta',2),aloneWith:'SOMEONE',meetingDate:'2026-12-02'},
 ];
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:[]}),hydrate:async rows=>rows,
  searchLeads:async()=>{leadReads++;return records;},
  searchClients:async(_keyword,filters)=>{clientReads++;assert.deepEqual(filters,{employeeName:'Rajat Gupta'});return[];}});
 const narrow=await pager.getPage(0,undefined,undefined,selected('Rajat Gupta','',{aloneWith:'SELF'}));
 assert.deepEqual(narrow.records.map(row=>row.meetingCode),['L1']);
 const wide=await pager.getPage(0,undefined,undefined,selected('Rajat Gupta'));
 assert.equal(wide.total,2);
 const other=await pager.getPage(0,undefined,undefined,selected('Rajat Gupta','',{aloneWith:'SOMEONE'}));
 assert.deepEqual(other.records.map(row=>row.meetingCode),['L2']);
 const dated=await pager.getPage(0,undefined,undefined,selected('Rajat Gupta','',{meetingDate:'range:2026-12-02,2026-12-02'}));
 assert.deepEqual(dated.records.map(row=>row.meetingCode),['L2']);
 assert.equal(leadReads,1);assert.equal(clientReads,1);
 pager.clear();await pager.getPage(0,undefined,undefined,selected('Rajat Gupta'));
 assert.equal(leadReads,2);assert.equal(clientReads,2);
});

test('different simultaneous column filters share employee candidates and cancellation isolates consumers',async()=>{
 const blocked=(()=>{let release;const promise=new Promise(resolve=>{release=resolve;});return{promise,release};})();
 let reads=0,sharedSignal;
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:[]}),hydrate:async rows=>rows,
  searchLeads:async(_query,signal)=>{reads++;sharedSignal=signal;await blocked.promise;return[
   {...lead('Rajat Gupta',1),aloneWith:'SELF'},{...lead('Rajat Gupta',2),aloneWith:'SOMEONE'}];},searchClients:async()=>[]});
 const controller=new AbortController();
 const cancelled=assert.rejects(pager.getPage(0,controller.signal,undefined,selected('Rajat Gupta','',{aloneWith:'SELF'})),{name:'AbortError'});
 const current=pager.getPage(0,undefined,undefined,selected('Rajat Gupta','',{aloneWith:'SOMEONE'}));
 await flush();controller.abort();assert.equal(sharedSignal.aborted,false);blocked.release();
 await cancelled;
 assert.deepEqual((await current).records.map(row=>row.meetingCode),['L2']);assert.equal(reads,1);
});

test('complete verified client snapshot serves later column filters without new network reads',async()=>{
 let lists=0,searches=0;
 const rows=[{...client('Rajat Gupta',1),aloneWith:'SELF'},{...client('Divya Gupta',2,'SC'),aloneWith:'SOMEONE'}];
 const source=createAssignedClientVerificationSearch({scope:()=> 'A',
  searchPage:async()=>{searches++;return{content:[],totalPages:0,totalElements:0};},
  verifiedPage:async()=>{lists++;return{content:rows,totalPages:1,totalElements:2};}});
 await source.search('',{employeeName:'Rajat Gupta'});
 assert.deepEqual((await source.search('',{aloneWith:'SOMEONE'})).map(row=>row.meetingCode),['C2']);
 assert.deepEqual((await source.search('',{employeeRole:'SC'})).map(row=>row.meetingCode),['C2']);
 assert.equal(searches,0);assert.equal(lists,1);
 // Backend keywords may match fields absent from the list, so keep server searches.
 await source.search('backend-only',{});assert.equal(searches,1);
 source.clear();await source.search('',{employeeName:'Rajat Gupta'});assert.equal(lists,2);
});


test('Client Meeting type falls back to the verified client list when search is empty, including pagination, combined filters and export',async()=>{
 const records=Array.from({length:135},(_,i)=>({...client('Divya Gupta',i),meetingDate:'2026-12-01',employeeRole:'SC',meetingConducted:'CONDUCTED'}));
 let lists=0,searches=0;
 const source=createAssignedClientVerificationSearch({scope:()=> 'A',searchPage:async()=>{searches++;return{content:[],totalElements:0,totalPages:0};},verifiedPage:async(page,size)=>{
 lists++;return{content:records.slice(page*size,(page+1)*size),totalElements:135,totalPages:1};
 }});
 const filters={meetingTitle:'Client Meeting',employeeRole:'SC',meetingDate:'range:2026-12-01,2026-12-01'};
 const entries=await source.search('',filters);assert.equal(entries.length,135);assert.equal(lists,1);
 const converted=await loadVerifiedClientSearchRecords(entries);
 const pager=create({scope:()=> 'A',fetchLeads:async()=>[{meetingCode:'L1',meetingTitle:'1st Meeting'}],fetchClients:async()=>{throw Error('Only the filter source should read lists');},hydrate:loadVerifiedClientSearchRecords,searchClients:async()=>converted});
 const query={key:'client-type',clientFilters:{meetingTitle:filters.meetingTitle,meetingDate:filters.meetingDate},matches:rows=>filterMeetingRecords(rows,filters)};
 const first=await pager.getPage(0,undefined,undefined,query),second=await pager.getPage(1,undefined,undefined,query);
 assert.equal(first.total,135);assert.equal(first.records.length,100);assert.equal(second.records.length,35);assert.ok(first.records.every(row=>row.isClientMeeting));
 const exported=await loadVerifiedSummaryExport({scope:()=> 'A',leads:async()=>[{meetingCode:'L1',meetingTitle:'1st Meeting'}],leadSearch:async()=>assert.fail('No keyword search'),clients:(keyword,view,signal)=>source.search(keyword,view,signal)}, {search:'',filters},new AbortController().signal);
 assert.equal(exported.length,135);assert.ok(exported.every(row=>row.isClientMeeting));assert.equal(lists,1,'reuse the same session-scoped verified snapshot');
 source.clear();await source.search('',filters);assert.equal(lists,2);
});
