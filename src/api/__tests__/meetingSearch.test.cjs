const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript');
test('existing lead search forwards documented backend fields, pagination, authentication and AbortSignal',async()=>{
 const out={},calls=[],controller=new AbortController();const code=ts.transpileModule(fs.readFileSync('src/api/meeting.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:{requestWithSessionRefresh:async(token,request)=>request(token)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>({success:true,data:{content:[],totalPages:0}})};});
 const body={keyword:'Arpit',verificationStatus:'VERIFIED',salesPersonName:'Rajat'};
 await out.meetingApi.search(body,2,100,controller.signal);
 assert.ok(calls[0].url.endsWith('/v1/meetings/search?page=2&size=100'));assert.equal(calls[0].init.method,'POST');assert.equal(calls[0].init.headers.Authorization,'Bearer test');assert.deepEqual(JSON.parse(calls[0].init.body),body);assert.equal(calls[0].init.signal,controller.signal);
});
