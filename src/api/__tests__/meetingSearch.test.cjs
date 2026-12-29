const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript');
test('Today includes conducted pending records without requiring a COMPLETED lifecycle status',async()=>{
 const out={},bodies=[];
 const records=Array.from({length:9},(_,index)=>({meetingCode:`M${index}`,meetingDate:'2026-12-21',meetingConducted:'CONDUCTED',verificationStatus:'PENDING',meetingStatus:index<5?'COMPLETED':'SCHEDULED'}));
 const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(_url,init)=>{
  const body=JSON.parse(init.body);bodies.push(body);
  const content=records.filter(record=>!body.meetingStatuses||body.meetingStatuses.includes(record.meetingStatus));
  return{ok:true,status:200,json:async()=>({success:true,data:{content,totalElements:content.length,totalPages:1}})};
 });
 const response=await out.meetingApi.getTeamConductedMeetings({fromDate:'2026-12-21',toDate:'2026-12-21',verificationStatuses:['PENDING','VERIFIED']});
 assert.equal(response.data.totalElements,9);
 assert.equal(Object.hasOwn(bodies[0],'meetingStatuses'),false);
 assert.equal(bodies[0].smOnly,true);
 assert.deepEqual(bodies[0].meetingConducted,['CONDUCTED']);
 await out.meetingApi.getTeamConductedMeetings({fromDate:'2026-12-20',toDate:'2026-12-20',verificationStatuses:['VERIFIED']});
 assert.deepEqual(bodies[1].meetingStatuses,['COMPLETED']);
});
test('existing lead search forwards documented backend fields, pagination, authentication and AbortSignal',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalPages:0}})};});
 const body={keyword:'Arpit',verificationStatus:'VERIFIED',salesPersonName:'Rajat'};
 await out.meetingApi.search(body,2,100,controller.signal);
 assert.ok(calls[0].url.endsWith('/v1/meetings/search?page=2&size=100'));assert.equal(calls[0].init.method,'POST');assert.equal(calls[0].init.headers.Authorization,'Bearer test');assert.deepEqual(JSON.parse(calls[0].init.body),body);assert.equal(calls[0].init.signal,controller.signal);
});

test('prospect search forwards enriched multi-select filters and stable sort without changing GET workflows',async()=>{
 const ex={},calls=[];
 const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'token'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},ex,
  async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalElements:0,totalPages:0,pageNumber:2,pageSize:100}})};});
 const body={verificationStatus:'VERIFIED',employeeCodes:['RM1','SC1'],employeeRoles:['RM','SC'],meetingTitles:['Intro Meeting'],aloneWith:['SELF','SOMEONE'],meetingConducted:['CONDUCTED'],fromDate:'2026-12-01',toDate:'2026-12-04'};
 await ex.meetingApi.search(body,2,100,undefined,['id,desc']);
 assert.deepEqual(JSON.parse(calls[0].init.body),body);
 assert.equal(new URL(calls[0].url).searchParams.get('sort'),'id,desc');
 await ex.meetingApi.getByVerificationStatus('VERIFIED');
 assert.ok(calls[1].url.endsWith('/v1/meetings?verificationStatus=VERIFIED'));
 assert.equal(calls[1].init.method,undefined);
});

test('TL pending summary requests only the authorized SM hierarchy with one aggregate call',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{teamMetrics:{pendingTask:27}}})};});
 const result=await out.meetingApi.getSalesDashboardSummary(controller.signal);
 assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/v1/meetings/dashboard/summary'));assert.equal(calls[0].init.method,'POST');assert.deepEqual(JSON.parse(calls[0].init.body),{smOnly:true});assert.ok(calls[0].init.signal instanceof AbortSignal);assert.equal(result.data.teamMetrics.pendingTask,27);
});

test('Pending task drilldown sends server pagination, search, SM scope and abort signal',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalElements:0,totalPages:0}})};});
 await out.meetingApi.getTeamPendingTasks({keyword:'Test',smEmployeeId:12},2,50,controller.signal);
 assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/v1/meetings/dashboard/pending-tasks?page=2&size=50'));assert.deepEqual(JSON.parse(calls[0].init.body),{taskScope:'PENDING',smOnly:true,keyword:'Test',smEmployeeId:12});assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test('This Week Task drilldown sends FUTURE_7_DAYS with hierarchy/search/pagination and no due-date range',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalElements:0,totalPages:0}})};});
 await out.meetingApi.getTeamThisWeekProspects({keyword:'Test',smEmployeeId:12},2,50,controller.signal);
 assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/v1/meetings/dashboard/prospects?page=2&size=50'));assert.deepEqual(JSON.parse(calls[0].init.body),{bucket:'FUTURE_7_DAYS',smOnly:true,keyword:'Test',smEmployeeId:12});assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test('Team conducted counts and lists use the same date/status/scope filters without requiring verification',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalElements:0,totalPages:0}})};});
 const range={fromDate:'2026-11-19',toDate:'2026-12-16'};
 await out.meetingApi.getTeamConductedMeetings(range,0,1,controller.signal);
 await out.meetingApi.getTeamConductedMeetings({...range,keyword:'Test',smEmployeeId:12},2,50,controller.signal);
 assert.ok(calls[0].url.endsWith('/v1/meetings/dashboard/meetings?page=0&size=1'));const body=JSON.parse(calls[0].init.body);assert.deepEqual(body,{...range,smOnly:true,meetingStatuses:['COMPLETED'],meetingConducted:['CONDUCTED'],meetingModes:['PHYSICAL','VIRTUAL/ONLINE','PHONE']});
 assert.deepEqual(JSON.parse(calls[1].init.body),{...body,keyword:'Test',smEmployeeId:12});assert.ok(calls[1].init.signal instanceof AbortSignal);
});

test('Clients Made count/list requests use conversion endpoint, hierarchy and date filters only',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalElements:0,totalPages:0}})};});
 const filter={fromDate:'2026-12-14',toDate:'2026-12-16',keyword:'Client',smEmployeeId:12};await out.meetingApi.getTeamConversions(filter,2,50,controller.signal);assert.ok(calls[0].url.endsWith('/v1/meetings/dashboard/conversions?page=2&size=50'));assert.deepEqual(JSON.parse(calls[0].init.body),{...filter,smOnly:true});assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test('initial SM_TL dashboard requests omit both individual manager and team-leader IDs',async()=>{
 const out={},calls=[];const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,
  async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalElements:0,totalPages:0}})};});
 const range={fromDate:'2026-12-14',toDate:'2026-12-16'};
 await out.meetingApi.getSalesTeamMembers();
 await out.meetingApi.getTeamProspects({},0,100);
 await out.meetingApi.getTeamConductedMeetings(range,0,100);
 assert.deepEqual(JSON.parse(calls[0].init.body),{});
 assert.deepEqual(JSON.parse(calls[1].init.body),{bucket:'ALL',smOnly:true});
 assert.deepEqual(JSON.parse(calls[2].init.body),{
  ...range,smOnly:true,meetingStatuses:['COMPLETED'],meetingConducted:['CONDUCTED'],meetingModes:['PHYSICAL','VIRTUAL/ONLINE','PHONE'],
 });
 for(const {init} of calls){
  const body=JSON.parse(init.body);
  assert.ok(!Object.hasOwn(body,'smEmployeeId'));
  assert.ok(!Object.hasOwn(body,'smTlEmployeeId'));
 }
});
