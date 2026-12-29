const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../salesTeam/__tests__/loadTs.cjs');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const client={id:'C10',clientId:10,clientCode:'C10',name:'Client Ten',phone:'',taskKind:'CLIENT'};
function harness(){
 const states=[],effects=[],requests=[];let cursor=0;
 const {RmTeamClientDetailScreen}=loadTs('src/screens/RmTeamClientDetailScreen.tsx',{
  react:{useState:initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return[states[i],value=>states[i]=typeof value==='function'?value(states[i]):value]},useEffect:effect=>effects.push(effect)},
  'react-native':{Pressable:'Button'},
  'src/modules/salesManager/tasks/SalesManagerLeadDetailScreen.tsx':{SalesManagerLeadDetailScreen:'SharedDetails'},
  'src/api/meeting.ts':{meetingApi:{getRmTlClient360:(id,signal)=>new Promise((resolve,reject)=>requests.push({id,signal,resolve,reject}))}},
 });
 return{effects,requests,render:()=>{cursor=0;return RmTeamClientDetailScreen({client,onBack(){}})}};
}
test('client 360 reuses RM/SC detail layout, supplies profile/history externally and remains read-only',async()=>{
 const h=harness();h.render();h.effects[0]();assert.equal(h.requests[0].id,10);
 h.requests[0].resolve({data:{client:{clientId:10,clientCode:'C10',clientName:'Verified name',mobileNumber:'9876543210'},assignment:{currentOwnerName:'Mapped RM',currentOwnerEmployeeCode:'RM1'},meetings:[{meetingCode:'M1',currentVerificationStatus:'VERIFIED',nextFollowupDate:'2026-12-30'},{meetingCode:'M2',currentVerificationStatus:'PENDING'}]}});await settle();
 const tree=h.render();assert.equal(tree.type,'SharedDetails');assert.equal(tree.props.lead.phone,'9876543210');assert.equal(tree.props.clientDetails.profile.assignedSalesPersonName,'Mapped RM');
 assert.equal(tree.props.clientDetails.history.history.length,2);assert.equal(tree.props.clientDetails.history.history[0].verificationStatus,'VERIFIED');assert.equal(tree.props.clientDetails.history.history[0].nextPlanDate,'2026-12-30');
 assert.equal(tree.props.onUpdateMeeting,undefined);assert.equal(h.requests.length,1);
});
test('client identity mismatch and backend denial cannot fall back to unrelated profile endpoints',async()=>{
 for(const fail of ['Access Denied','mismatch']){
  const h=harness();h.render();h.effects[0]();if(fail==='mismatch')h.requests[0].resolve({data:{client:{clientId:99,clientCode:'OTHER'},meetings:[]}});else h.requests[0].reject(new Error(fail));await settle();
  const tree=h.render();assert.ok(tree.props.clientDetails.profileError);assert.equal(tree.props.clientDetails.profile,null);assert.equal(h.requests.length,1);
  tree.props.headerAction.props.onPress();h.render();h.effects.at(-1)();assert.equal(h.requests.length,2);h.requests[1].resolve({data:{client:{clientId:10,clientCode:'C10'},meetings:[]}});await settle();
 }
});
test('leaving client details cancels updates from late responses',async()=>{
 const h=harness();h.render();const stop=h.effects[0]();stop();h.requests[0].resolve({data:{client:{clientId:10,clientCode:'C10'},meetings:[]}});await settle();assert.equal(h.render().props.clientDetails.profile,null);assert.equal(h.requests[0].signal.aborted,true);
});
