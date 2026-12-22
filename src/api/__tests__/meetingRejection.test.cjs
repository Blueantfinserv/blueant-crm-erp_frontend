const { getApiErrorMessage } = require('../../screens/salesTeam/__tests__/loadTs.cjs').loadTs('src/api/apiErrorMessage.ts');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function api(file, response, authenticated=true) {
 const out={},calls=[],events=[];
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=>authenticated?'test-token':null}}:name.includes('authenticatedRequest')?{requestWithSessionRefresh:async(token,request)=>request(token)}:{getApiErrorMessage,publishClientMeetingChange:code=>events.push(code)},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>response};});
 return {service:out.meetingApi??out.clientMeetingApi,calls,events};
}
for(const [kind,file] of [['lead','src/api/meeting.ts'],['client','src/api/clientMeeting.ts']]) {
 test(`${kind} rejection sends encoded mandatory query reason without a JSON body`,async()=>{
  const {service,calls}=api(file,{success:true,data:{meetingCode:'M/1',verificationStatus:'REJECTED'}});
  await service.reject(' M/1 ',' Invalid & incomplete? ');
  assert.equal(calls.length,1);
  assert.ok(calls[0].url.endsWith(`/v1/${kind==='lead'?'meetings':'client-meetings'}/verification/M%2F1/reject?reason=Invalid%20%26%20incomplete%3F`));
  assert.equal(calls[0].init.method,'POST');assert.equal(calls[0].init.body,undefined);
  assert.equal(calls[0].init.headers.Authorization,'Bearer test-token');
 });
 test(`${kind} rejection refuses empty reasons and missing authentication`,async()=>{
  const x=api(file,{success:true,data:{}});await assert.rejects(()=>x.service.reject('M','  '),/required/);assert.equal(x.calls.length,0);
  const y=api(file,{},false);await assert.rejects(()=>y.service.reject('M','Reason'),/Authentication/);assert.equal(y.calls.length,0);
 });
 test(`${kind} rejection propagates a backend failure without publishing success`,async()=>{
  const x=api(file,{success:false,message:'Meeting already verified'});
  await assert.rejects(()=>x.service.reject('M','Reason'),/already verified/);assert.equal(x.events.length,0);
 });
}
test('client rejection invalidates meeting consumers only after confirmed success',async()=>{
 const x=api('src/api/clientMeeting.ts',{success:true,data:{clientCode:'C1',verificationStatus:'REJECTED'}});
 await x.service.reject('M','Wrong details');assert.deepEqual(x.events,['C1']);
});
