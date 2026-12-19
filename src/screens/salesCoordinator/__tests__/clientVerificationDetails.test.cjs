const { withUiModules } = require('../../../testUtils/uiTestModules.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve('src/screens/salesCoordinator');
function loader(api={}){
 const cache=new Map();
 function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file);
  const ex={};cache.set(file,ex);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  new Function('require','exports',code)(withUiModules(name=>{
   if(name.endsWith('/api/clientMeeting'))return{clientMeetingApi:api};
   if(name.endsWith('/api/meeting'))return{meetingApi:{}};
   if(name.endsWith('/api/lead'))return{leadApi:{}};
   if(name.endsWith('/api/leadSearch'))return{leadSearchApi:{}};
   return name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name);
  }),ex);return ex;
 }return name=>load(path.join(root,name+'.ts'));
}
const entry=(more={})=>({meetingCode:'BA-CLM-TEST',clientId:42,clientCode:'CLIENT-42',clientName:'Example Client',assignedEmployeeCode:'SC1',assignedEmployeeName:'Coordinator',employeeRole:'SC',
 meetingDate:'2026-11-04',newMeetingDate:'2026-11-20',meetingTime:{hour:17,minute:30,second:0},meetingTimeOfDay:{hour:9,minute:15,second:0},
 meetingMode:'PHONE',meetingConducted:'CONDUCTED',nextFollowupDate:null,aloneWith:'SELF',remarks:'PC verification note',verificationStatus:'VERIFIED',...more});
const detail={meetingCode:'BA-CLM-TEST',clientId:42,clientCode:'CLIENT-42',meetingDate:'2026-11-04',meetingTime:'09:15:00',remarks:'RM/SC original discussion',nextPlanDate:'2027-01-04'};
const reads={getMeeting:async()=>detail,getProfile:async()=>({clientCode:'CLIENT-42'})};
function responseFields(meeting){
 const load=loader(),ex={};
 const code=ts.transpileModule(fs.readFileSync(path.join(root,'components/MeetingDetails.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports',code)(withUiModules(name=>{
  if(name==='react-native')return{View:'View',Text:'Text',Pressable:'Pressable',useWindowDimensions:()=>({width:1400})};
  if(name==='react-native-paper')return{Icon:'Icon'};
  if(name.includes('salesCoordinatorStyles'))return{styles:{},popupStyles:{}};
  if(name.endsWith('/coordinatorUtils'))return load('coordinatorUtils');
  if(name.endsWith('/coordinatorConstants'))return{FIELDS:[]};
  return require(name);
 }),ex);
 const tree=ex.ClientVerificationDetails({meeting});return Object.fromEntries(tree.props.children[1].props.fields);
}
test('verification normalization retains PC time/date/remarks while preserving original meeting time separately',()=>{
 const data=loader()('coordinatorData'),raw=entry(),before=structuredClone(raw);
 const normalized=data.normalizeClientVerification(raw);
 assert.equal(normalized.meetingTiming,'17:30:00');assert.equal(normalized.verificationMeetingDate,'2026-11-20');assert.equal(normalized.verificationRemarks,'PC verification note');
 assert.deepEqual(normalized.meetingTime,{hour:9,minute:15,second:0});
 assert.equal(data.normalizeClientVerification(normalized).meetingTiming,'17:30:00');assert.deepEqual(raw,before);
});
test('normal Verified list to selected Details preserves distinct PC and RM/SC values without extra list calls',async()=>{
 let detailCalls=0;
 const data=loader({getMeeting:async()=>{throw Error('Complete list must not hydrate');},getProfile:async()=>{throw Error('Complete list must not fetch profiles');}})('coordinatorData');
 const [record]=await data.loadVerifiedClientSearchRecords([entry()]);
 assert.equal(record.meetingDate,'2026-11-20','Verified list uses the PC-confirmed meeting date');
 const selected=structuredClone(record);
 const popup=await data.hydrateCoordinatorClientMeeting(record,undefined,{...reads,getMeeting:async()=>{detailCalls++;return detail;}},'verified-popup');
 assert.equal(detailCalls,1);assert.equal(popup.meetingRemarks,'RM/SC original discussion');assert.equal(popup.verificationRemarks,'PC verification note');
 assert.equal(popup.meetingDate,'2026-11-20','Details must retain the same confirmed date as the list');
 assert.equal(popup.meetingTiming,'17:30:00');assert.equal(popup.verificationMeetingDate,'2026-11-20');assert.deepEqual(popup.meetingTime,{hour:9,minute:15,second:0});
 const fields=responseFields(popup);assert.equal(fields['Meeting Time'],'17:30:00');assert.equal(fields['Remarks by PC'],'PC verification note');assert.equal(fields['Meeting Date'],'2026-11-20');
 assert.deepEqual(record,selected);
});

test('RM and SC verified dates use confirmed meeting dates and never verifiedAt',async()=>{
 const data=loader()('coordinatorData');
 for(const employeeRole of ['RM','SC']){
  const [confirmed,fallback]=await data.loadVerifiedClientSearchRecords([
   entry({employeeRole,meetingDate:'2026-12-07',newMeetingDate:'2026-12-05',verifiedAt:'2026-12-07T11:05:12'}),
   entry({employeeRole,newMeetingDate:undefined,meetingDate:'2026-12-04',verifiedAt:'2026-12-07T11:05:12'}),
  ]);
  assert.equal(confirmed.meetingDate,'2026-12-05');
  assert.equal(fallback.meetingDate,'2026-12-04');
  assert.equal(confirmed.meetingVerificationDate,'2026-12-07T11:05:12');
 }
});
test('backend-search and Assigned To results keep PC answers when opening Details',async()=>{
 const load=loader(),data=load('coordinatorData');
 const [search]=await data.loadVerifiedClientSearchRecords([entry()]);
 const popup=await data.hydrateCoordinatorClientMeeting(search,undefined,reads,'verified-popup');
 assert.equal(responseFields(popup)['Meeting Time'],'17:30:00');assert.equal(responseFields(popup)['Remarks by PC'],'PC verification note');
 assert.equal(popup.meetingRemarks,'RM/SC original discussion');
});
test('role filter catalog also preserves verification answers for selected Details',async()=>{
 const load=loader(),data=load('coordinatorData');
 const pager=load('verifiedMeetingPaging').createVerifiedMeetingPager({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:[entry()],totalPages:1,totalElements:1}),hydrate:async()=>{throw Error('No catalog hydration');}});
 const result=await pager.getPage(0,undefined,undefined,{key:'SC',clientFilters:{employeeRole:'SC'},matches:rows=>rows});
 const popup=await data.hydrateCoordinatorClientMeeting(result.records[0],undefined,reads,'verified-popup');
 assert.equal(responseFields(popup)['Meeting Time'],'17:30:00');assert.equal(responseFields(popup)['Remarks by PC'],'PC verification note');
});
test('empty/null PC answers do not fall back to original sales time, date or remarks',async()=>{
 const data=loader()('coordinatorData');
 for(const answers of [{meetingTime:null,newMeetingDate:null,remarks:null},{meetingTime:'',newMeetingDate:null,remarks:''}]){
  const [record]=await data.loadVerifiedClientSearchRecords([entry(answers)]);
  const popup=await data.hydrateCoordinatorClientMeeting(record,undefined,reads,'verified-popup'),fields=responseFields(popup);
  assert.equal(popup.meetingRemarks,'RM/SC original discussion');
  assert.equal(fields['Meeting Time'],'—');assert.equal(fields['Remarks by PC'],'—');assert.equal(fields['Meeting Date'],'—');
 }
 const fields=responseFields({isClientMeeting:true,meetingDate:'2026-11-04',meetingTime:{hour:9},remarks:'RM only'});
 assert.equal(fields['Meeting Time'],'—');assert.equal(fields['Remarks by PC'],'—');assert.equal(fields['Meeting Date'],'—');
});
test('legacy explicit PC remarks and string clock times remain supported',async()=>{
 const data=loader()('coordinatorData');
 const record=data.searchedClientVerificationRecord(detail,entry({meetingTime:'18:00:00',verificationRemarks:'Explicit PC note'}));
 assert.equal(record.meetingTiming,'18:00:00');assert.equal(record.verificationRemarks,'Explicit PC note');assert.equal(record.meetingRemarks,'RM/SC original discussion');
});
test('newly verified local records retain the submitted PC time/date before any list refresh',()=>{
 const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
 const start=source.indexOf('      const verifiedClientRecord: MeetingResponse ='),end=source.indexOf('      removePendingMeeting(meeting.meetingCode);',start);
 const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 const load=loader(),data=load('coordinatorData'),utils=load('coordinatorUtils');
 const ctx={verifiedClientMeeting:{...detail,remarks:'PC submitted note'},meeting:{...detail,meetingRemarks:detail.remarks},currentUser:{employeeId:'PC1'},
  clientForm:{newMeetingDate:'2026-11-20',meetingDate:'2026-11-04',meetingTime:'17:30:00',aloneWith:'SELF'},
  isNotConducted:false,businessTypes:[],businessItems:[],investmentAmount:undefined,remarks:'PC submitted note',clientMeetingAsCoordinatorRecord:data.clientMeetingAsCoordinatorRecord,clientMeetingTime:utils.clientMeetingTime};
 const record=new Function('ctx','with(ctx){'+code+';return verifiedClientRecord;}')(ctx);
 assert.equal(responseFields(record)['Meeting Time'],'17:30:00');assert.equal(responseFields(record)['Meeting Date'],'2026-11-20');
 assert.equal(responseFields(record)['Remarks by PC'],'PC submitted note');assert.equal(record.meetingRemarks,'RM/SC original discussion');
});
