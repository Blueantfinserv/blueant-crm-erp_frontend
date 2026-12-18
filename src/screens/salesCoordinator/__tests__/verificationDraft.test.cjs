const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const {loadTs}=require('../../salesTeam/__tests__/loadTs.cjs');
const drafts=loadTs('src/screens/salesCoordinator/verificationDraft.ts');
const {emptyForm,emptyClientVerificationForm}=loadTs('src/screens/salesCoordinator/coordinatorForms.ts');
test('lead Hold supports partial answers and round trips without final verification validation',()=>{
 const form={...emptyForm(),ageGroup:'AGE_25_35',meetingWith:'SELF',personName:'stale person'};
 const payload=drafts.leadDraftPayload(form);
 assert.equal(payload.meetingTiming,undefined);assert.equal(payload.aloneWith,'SELF');assert.equal(payload.personName,undefined);
 assert.equal(drafts.restoreLeadDraft(emptyForm(),payload).ageGroup,'AGE_25_35');
 assert.equal(drafts.restoreLeadDraft(emptyForm(),{meetingTiming:'12:30'}).meetingTiming,'12:30:00');
 assert.equal(drafts.restoreLeadDraft(emptyForm(),{meetingTiming:{hour:12,minute:30}}).meetingTiming,'12:30:00');
});
test('client Hold round trips business items, dates, app answer and remarks without UI-only flags',()=>{
 const form={...emptyClientVerificationForm(),businessGenerated:'YES',businessItems:[{businessType:'SIP',amount:'1500'}],blueantAppUsed:'NO',remarks:'Call again',nextFollowupDate:'2026-12-25'};
 const payload=drafts.clientDraftPayload(form);
 assert.equal(payload.blueantAppLocked,undefined);assert.equal(payload.businessItems[0].amount,1500);
 const restored=drafts.restoreClientDraft(emptyClientVerificationForm(),payload);
 assert.deepEqual(restored.businessItems,form.businessItems);assert.equal(restored.remarks,'Call again');assert.equal(restored.nextFollowupDate,'2026-12-25');
 assert.throws(()=>drafts.clientDraftPayload({...form,businessItems:[{businessType:'SIP',amount:'oops'}]}),/valid business amount/);
});
for(const [kind,file] of [['lead','src/api/meeting.ts'],['client','src/api/clientMeeting.ts']]) {
 test(`${kind} Hold GET/POST uses documented draft contract and does not publish final verification`,async()=>{
  const out={},calls=[],events=[];
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const draft={hasDraft:true,draftState:'ACTIVE',draftData:{meetingDate:'2026-12-18'}};
  new Function('require','exports','fetch',code)(name=>name.includes('SecureStorageService')?{SecureStorageService:{getToken:async()=> 'test'}}:name.includes('authenticatedRequest')?{requestWithSessionRefresh:async(t,fn)=>fn(t)}:{publishClientMeetingChange:()=>events.push('change')},out,async(url,init)=>{calls.push({url,init});return{ok:true,status:200,json:async()=>kind==='client'?{success:true,data:draft}:draft};});
  const service=out.meetingApi??out.clientMeetingApi;
  assert.deepEqual(await service.getVerificationDraft('M/1'),draft);
  const payload={meetingDate:'2026-12-18'};
  assert.deepEqual(await service.saveVerificationDraft('M/1',payload),draft);
  assert.ok(calls[0].url.endsWith('/verification/M%2F1/draft'));assert.equal(calls[0].init.body,undefined);
  assert.equal(calls[1].init.method,'POST');assert.deepEqual(JSON.parse(calls[1].init.body),payload);assert.equal(events.length,0);
 });
}
