const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve('src/screens');
function loader(apis={}){
 const cache=new Map();
 function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file);
  const ex={};cache.set(file,ex);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  new Function('require','exports',code)(name=>{
   for(const [suffix,value]of Object.entries(apis))if(name.endsWith(suffix))return value;
   return name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name);
  },ex);return ex;
 }return name=>load(path.join(root,name+'.ts'));
}
const pure=loader();const ownership=pure('assignedLeadWorkspace');

test('task-sized pages load 1,200 leads in three reads and honor backend page-size caps',async()=>{
 for(const returnedSize of [500,100]){
  const calls=[];
  const rows=Array.from({length:1200},(_,id)=>({leadId:id,assignedEmployeeCode:'AT1404',assignmentSource:'SALES_COORDINATOR'}));
  const load=loader({'/clientMeeting':{clientMeetingApi:{}},'/meeting':{meetingApi:{}},'/lead':{leadApi:{}},'/leadSearch':{leadSearchApi:{search:async body=>{
   calls.push(body.page);assert.equal(body.size,500);
   return{data:{content:rows.slice(body.page*returnedSize,(body.page+1)*returnedSize),pageSize:returnedSize,totalElements:rows.length}};
  }}}});
  const result=await load('salesCoordinator/coordinatorData').loadCoordinatorAssignedLeads(undefined,undefined,500);
  assert.equal(result.length,1200);assert.equal(calls.length,Math.ceil(1200/returnedSize));
  assert.deepEqual(result.map(row=>row.leadId),rows.map(row=>row.leadId));
 }
});

test('a missing assigned lead page is an error rather than an incomplete task count',async()=>{
 const load=loader({'/clientMeeting':{clientMeetingApi:{}},'/meeting':{meetingApi:{}},'/lead':{leadApi:{}},'/leadSearch':{leadSearchApi:{search:async body=>body.page===0
  ?{data:{content:[{leadId:1}],totalPages:2,totalElements:2}}:{data:{}}}}});
 await assert.rejects(load('salesCoordinator/coordinatorData').loadCoordinatorAssignedLeads(undefined,undefined,500),/incomplete/);
});
function crmLoader(search,currentUser={employeeId:'CRM1'}){
 const source=fs.readFileSync(path.join(root,'CrmOnboardingScreen.tsx'),'utf8');
 const snippet=source.slice(source.indexOf('const loadCrmAssignedLeads ='),source.indexOf('export function CrmOnboardingScreen'));
 const code=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 return new Function('leadSearchApi','SecureStorageService','roleCode','isPcOnlyAssignedLead',code+';return loadCrmAssignedLeads;')(
  {search},{getUserData:async()=>currentUser},value=>String(value??'').trim().toUpperCase().replace(/[\s-]+/g,'_'),ownership.isPcOnlyAssignedLead);
}
test('TS1208 ownership uses stable employee code and never a name/mobile match',()=>{
 for(const assignedEmployeeCode of ['TS1208',' ts1208 '])assert.equal(ownership.isPcOnlyAssignedLead({assignedEmployeeCode}),true);
 for(const record of [{assignedEmployeeName:'Tejprakash Sharma'},{assignedEmployeeCode:'OTHER',assignedEmployeeName:'Tejprakash Sharma'},{}])assert.equal(Boolean(ownership.isPcOnlyAssignedLead(record)),false);
});
test('Tejprakash normalization preserves original assignment metadata and unrelated employees',()=>{
 const record={leadId:1,assignedEmployeeCode:'TS1208',assignedEmployeeName:'Teprakash',assignedEmployeeRole:'RELATIONSHIP_MANAGER',assignmentSource:'CRM',assignedByEmployeeCode:'CRM1',assignmentDate:'2026-09-01'};
 const before=structuredClone(record),normalized=ownership.normalizePcAssignedLead(record);
 assert.equal(normalized.assignedEmployeeName,'Tejprakash Sharma');assert.equal(normalized.assignedEmployeeRole,'SALES_MANAGER');
 assert.equal(normalized.assignmentSource,'CRM');assert.equal(normalized.assignedByEmployeeCode,'CRM1');assert.deepEqual(record,before);
 const other={...record,assignedEmployeeCode:'AT1404'};assert.equal(ownership.normalizePcAssignedLead(other),other);
});
test('65 PC plus 15 historical CRM leads become 80 PC and zero CRM Tejprakash leads across all pages',async()=>{
 const existing=Array.from({length:65},(_,i)=>({leadId:i,leadCode:'L'+i,assignedEmployeeCode:'TS1208',assignedEmployeeName:'Tejprakash Sharma',assignmentSource:'SALES_COORDINATOR',assignedEmployeeRole:'SALES_MANAGER'}));
 const historical=Array.from({length:15},(_,i)=>({leadId:65+i,leadCode:'L'+(65+i),assignedEmployeeCode:i%2?'TS1208':' ts1208 ',assignedEmployeeName:i%2?'Tejprakash':'TS1208',assignmentSource:i%3?'CRM':'DIRECT',assignedEmployeeRole:'RELATIONSHIP_MANAGER',assignedByEmployeeCode:'CRM1',assignmentDate:'2026-09-01',assignedAt:'2026-08-01'}));
 const others=Array.from({length:40},(_,i)=>({leadId:100+i,assignedEmployeeCode:'VA0607',assignedEmployeeName:'Vikram Aggrawal',assignedEmployeeRole:'RELATIONSHIP_MANAGER',assignmentSource:'CRM'}));
 const extra={leadId:999,assignedEmployeeCode:'RG1108',assignedEmployeeName:'Rajat Gupta',assignmentSource:'SALES_COORDINATOR'};
 const all=[...existing,...others,...historical,extra],before=structuredClone(all),pcPages=[],crmPages=[];
 const page=(calls)=>async body=>{calls.push(body.page);assert.equal(body.size,100);return{data:{content:all.slice(body.page*100,(body.page+1)*100),totalPages:2}};};
 const load=loader({'/clientMeeting':{clientMeetingApi:{}},'/meeting':{meetingApi:{}},'/lead':{leadApi:{}},'/leadSearch':{leadSearchApi:{search:page(pcPages)}}});
 const pc=await load('salesCoordinator/coordinatorData').loadCoordinatorAssignedLeads();
 const crm=await crmLoader(page(crmPages))([{employeeCode:'TS1208',role:'RELATIONSHIP_MANAGER'},{employeeCode:'VA0607',role:'RELATIONSHIP_MANAGER'}]);
 const assignedToTej=pc.filter(ownership.isPcOnlyAssignedLead);
 assert.equal(assignedToTej.length,80);assert.equal(crm.filter(ownership.isPcOnlyAssignedLead).length,0);
 assert.equal(pc.length,81);assert.equal(crm.length,40);assert.equal(new Set(pc.map(row=>row.leadId)).size,pc.length);
 assert.deepEqual(pcPages,[0,1]);assert.deepEqual(crmPages,[0,1]);assert.deepEqual(all,before);
 const {matchesCoordinatorAssignment}=load('salesCoordinator/coordinatorUtils');
 assert.equal(assignedToTej.filter(row=>matchesCoordinatorAssignment('Samridhi Saini',row)).length,80);
 assert.equal(assignedToTej.filter(row=>matchesCoordinatorAssignment('Aarti Kumari',row)).length,0);
 assert.equal(assignedToTej.filter(row=>row.assignedEmployeeName==='Tejprakash Sharma').length,80);
 assert.ok(assignedToTej.filter(row=>row.leadId>=65).every(row=>row.assignedAt==='2026-09-01'));
 const {assignedLeadExportRows}=load('salesCoordinator/assignedLeadExport');
 assert.equal(assignedLeadExportRows(assignedToTej,[],[],[]).length,80);
});
test('Tejprakash leads with legacy or absent source flags still route to PC; other direct leads stay excluded',async()=>{
 const load=loader({'/clientMeeting':{clientMeetingApi:{}},'/meeting':{meetingApi:{}},'/lead':{leadApi:{}},'/leadSearch':{leadSearchApi:{search:async()=>({data:{totalPages:1,content:[
  {leadId:1,assignedEmployeeCode:'TS1208'}, {leadId:2,assignedEmployeeCode:'TS1208',assignmentSource:'CRM'},
  {leadId:3,assignedEmployeeCode:'OTHER',assignmentSource:'DIRECT'}, {leadId:4,assignedEmployeeName:'Tejprakash Sharma',assignmentSource:'DIRECT'},
 ]}})}}});
 assert.deepEqual((await load('salesCoordinator/coordinatorData').loadCoordinatorAssignedLeads()).map(row=>row.leadId),[1,2]);
});
test('new TS1208 assignment is not optimistically inserted into the CRM Assigned Leads list',()=>{
 const source=fs.readFileSync(path.join(root,'CrmOnboardingScreen.tsx'),'utf8');
 const start=source.indexOf('      if (!isPcOnlyAssignedLead({ assignedEmployeeCode: form.salesPersonEmployeeCode }))');
 assert.ok(start>0);const end=source.indexOf("      setMessage({ type: 'success'",start);
 const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 for(const employeeCode of ['TS1208','VA0607']){
  let records=[];
  new Function('form','lead','selectedTarget','setAssignedLeads','isPcOnlyAssignedLead',code)(
   {salesPersonEmployeeCode:employeeCode},{leadId:1},{role:'RELATIONSHIP_MANAGER'},update=>{records=update(records);},ownership.isPcOnlyAssignedLead);
  assert.equal(records.length,employeeCode==='TS1208'?0:1);
 }
});
