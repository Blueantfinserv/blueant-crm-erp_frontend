const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript');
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
