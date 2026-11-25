const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const exported={};
new Function('exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../crmFamilyManagement.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(exported);
const {linkFamilyClients,loadFamilyClientDirectory}=exported;
function harness(profiles={},families={}){
 const people={A:{id:1,clientCode:'A'},B:{id:2,clientCode:'B'},...structuredClone(profiles)};
 const records=structuredClone(families),calls=[];
 let failMember;
 const api={
  getAssignedClientProfile:async code=>structuredClone(people[code]),
  getFamily:async code=>structuredClone(records[code]),
  createFamily:async name=>{calls.push(['create',name]);records.NEW={familyCode:'NEW',familyName:name,members:[]};return structuredClone(records.NEW);},
  addFamilyMember:async(code,id,relationship,head)=>{calls.push(['add',code,id,relationship,head]);if(failMember===id)throw Error('Access Denied');const person=Object.values(people).find(p=>p.id===id);person.familyCode=code;records[code].members.push({clientId:id,clientCode:person.clientCode,membershipStatus:'ACTIVE',relationshipToHead:relationship});},
 };
 return {api,calls,people,records,fail:id=>{failMember=id;}};
}
const options={currentCode:'A',selectedCode:'B',familyName:'Test Family',currentRelationship:'OTHER',selectedRelationship:'SPOUSE'};
test('creates a named family and adds both clients without automatically selecting a head',async()=>{
 const h=harness();const result=await linkFamilyClients(options,h.api);
 assert.deepEqual(h.calls,[['create','Test Family'],['add','NEW',1,'OTHER',false],['add','NEW',2,'SPOUSE',false]]);
 assert.equal(result.members.length,2);assert.equal(result.familyHeadClientId,undefined);
});
test('adds selected client to current family and leaves existing head unchanged',async()=>{
 const h=harness({A:{id:1,clientCode:'A',familyCode:'F'}},{F:{familyCode:'F',familyHeadClientId:1,members:[{clientId:1,clientCode:'A'}]}});
 const result=await linkFamilyClients(options,h.api);
 assert.deepEqual(h.calls,[['add','F',2,'SPOUSE',false]]);assert.equal(result.familyHeadClientId,1);
});
test('joins current client to selected client existing family without creating a new family',async()=>{
 const h=harness({B:{id:2,clientCode:'B',familyCode:'F'}},{F:{familyCode:'F',members:[{clientId:2,clientCode:'B'}]}});
 await linkFamilyClients({...options,familyName:''},h.api);
 assert.deepEqual(h.calls,[['add','F',1,'OTHER',false]]);
});
test('same-family membership is idempotent; different families and self selection are rejected',async()=>{
 const h=harness({A:{id:1,clientCode:'A',familyCode:'F'},B:{id:2,clientCode:'B',familyCode:'F'}},{F:{familyCode:'F',members:[{clientId:1,clientCode:'A'},{clientId:2,clientCode:'B'}]}});
 await linkFamilyClients(options,h.api);assert.deepEqual(h.calls,[]);
 h.people.B.familyCode='OTHER';await assert.rejects(linkFamilyClients(options,h.api),/different families/);assert.deepEqual(h.calls,[]);
 await assert.rejects(linkFamilyClients({...options,selectedCode:'A'},h.api),/different client/);
});
test('retry after partial member failure reuses created family and never creates a duplicate',async()=>{
 const h=harness();h.fail(2);let knownFamilyCode;
 await assert.rejects(linkFamilyClients(options,h.api,f=>{knownFamilyCode=f.familyCode;}),/Access Denied/);
 assert.equal(knownFamilyCode,'NEW');h.fail(undefined);
 await linkFamilyClients({...options,knownFamilyCode},h.api);
 assert.equal(h.calls.filter(c=>c[0]==='create').length,1);
 assert.equal(h.calls.filter(c=>c[0]==='add'&&c[2]===1).length,1);
});
test('retry reuses headless family even if adding first member failed',async()=>{
 const h=harness();h.fail(1);let knownFamilyCode;
 await assert.rejects(linkFamilyClients(options,h.api,f=>{knownFamilyCode=f.familyCode;}),/Access Denied/);
 h.fail(undefined);await linkFamilyClients({...options,knownFamilyCode},h.api);
 assert.equal(h.calls.filter(c=>c[0]==='create').length,1);
});
test('missing family name, profile permission errors and identity mismatches never create a family',async()=>{
 const h=harness();await assert.rejects(linkFamilyClients({...options,familyName:''},h.api),/family name/);
 h.people.B.clientCode='WRONG';await assert.rejects(linkFamilyClients(options,h.api),/identity changed/);
 await assert.rejects(linkFamilyClients(options,{...h.api,getAssignedClientProfile:async()=>{throw Error('403');}}),/403/);
 assert.deepEqual(h.calls,[]);
});

test('membership changes after search require a fresh selection rather than silently joining another family',async()=>{
 const h=harness({B:{id:2,clientCode:'B',familyCode:'CHANGED'}});
 await assert.rejects(linkFamilyClients({...options,selectedExpectedFamilyCode:''},h.api),/membership changed/);
 assert.deepEqual(h.calls,[]);
});
test('client search covers every page including unassigned clients with bounded requests',async()=>{
 let active=0,peak=0;const calls=[],snapshots=[];
 await loadFamilyClientDirectory(async n=>{calls.push(n);peak=Math.max(peak,++active);await new Promise(r=>setTimeout(r,1));active--;return{number:n,totalPages:28,content:[{id:n+1,clientCode:'C'+n,clientName:n===27?'Last Client':'Client'}]};},()=>true,(rows,complete)=>snapshots.push({rows,complete}));
 assert.equal(calls.length,28);assert.ok(peak<=3);assert.equal(snapshots.at(-1).complete,true);assert.equal(snapshots.at(-1).rows.length,28);assert.equal(snapshots.at(-1).rows.at(-1).clientName,'Last Client');
});
test('search failures preserve partial results and cancellation suppresses publication',async()=>{
 const snapshots=[];
 await assert.rejects(loadFamilyClientDirectory(async n=>{if(n)throw Error('Denied');return{number:0,totalPages:2,content:[{id:1,clientCode:'A'}]};},()=>true,rows=>snapshots.push(rows)),/Denied/);
 assert.equal(snapshots[0].length,1);
 let valid=true;await loadFamilyClientDirectory(async()=>{valid=false;return{totalPages:1,content:[]};},()=>valid,()=>{throw Error('Late publish');});
});
