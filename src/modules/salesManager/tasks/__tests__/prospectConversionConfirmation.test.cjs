const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../../forms/LeadWorkflowForm.jsx'),'utf8');

function harness(role,type='meeting-update'){
 const state=[];let cursor=0,tree;const submitted=[];
 const exported={};
 const react={useRef:value=>({current:value}),useMemo:fn=>fn(),useEffect:()=>{},useState:initial=>{
  const index=cursor++;if(!(index in state))state[index]=typeof initial==='function'?initial():initial;
  return[state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}];
 }};
 const rn={ActivityIndicator:'Spinner',Alert:{alert(){}},Image:'Image',KeyboardAvoidingView:'Keyboard',Modal:'Modal',Platform:{OS:'web'},
  Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:value=>value,absoluteFillObject:{}},Text:'Text',TextInput:'Input',useWindowDimensions:()=>({width:1200}),View:'View'};
 new Function('require','exports',ts.transpileModule(source,{fileName:'LeadWorkflowForm.jsx',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText)(name=>{
  if(name.includes('notConductedFollowUp'))return require('../../../../screens/salesTeam/__tests__/loadTs.cjs').loadTs('src/utils/notConductedFollowUp.ts');
  if(name==='react')return react;if(name==='react-native')return rn;
  if(name==='@react-native-picker/picker')return{Picker:Object.assign(()=>null,{Item:'Item'})};
  if(name==='react-native-paper')return{Icon:'Icon'};if(name==='expo-linear-gradient')return{LinearGradient:'Gradient'};
  if(name==='expo-image-picker'||name==='expo-location')return{};
  return require(name);
 },exported);
 const render=()=>{cursor=0;tree=exported.default({role,type,lead:{name:'Prospect',meetingCode:'M1'},onClose(){},onSubmit:async payload=>{submitted.push(payload);return 'Saved';}});return tree;};
 const walk=value=>value==null||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(walk):[value,...walk(value.props?.children)];
 const nodes=()=>walk(tree);
 const text=value=>value==null||typeof value==='boolean'?'':typeof value!=='object'?String(value):Array.isArray(value)?value.map(text).join(''):text(value.props?.children);
 const select=value=>{nodes().find(node=>node.props?.placeholder==='Select prospect status').props.onSelect(value);render();};
 const answer=label=>{nodes().find(node=>node.type==='Pressable'&&text(node)===label).props.onPress();render();};
 const status=()=>nodes().find(node=>node.props?.placeholder==='Select prospect status')?.props.value;
 const modal=()=>nodes().find(node=>node.type==='Modal');
 const fill=()=>{const form=state.find(value=>value&&typeof value==='object'&&'leadStatus'in value);Object.assign(form,{meetingMode:'Physical',remarks:'Discussion',liveLocation:{latitude:0,longitude:0}});render();};
 const submit=async()=>{nodes().find(node=>node.type==='Pressable'&&text(node)==='Submit Update').props.onPress();await new Promise(resolve=>setImmediate(resolve));render();};
 render();return{render,nodes,text,select,answer,status,modal,fill,submit,submitted};
}

for(const role of ['SALES_MANAGER','RELATIONSHIP_MANAGER','SALES_COORDINATOR']){
 test(`${role}: conversion requires Yes, preserves selection and submits only through the existing submit action`,async()=>{
  const h=harness(role);h.fill();h.select('Work In Progress');assert.equal(h.modal(),undefined);
  h.select('Converted as Client');assert.ok(h.modal());assert.ok(h.text(h.modal()).includes('Do you want to convert this lead?'));
  assert.equal(h.status(),'Work In Progress');await h.submit();assert.equal(h.submitted.length,0);
  h.answer('Yes');assert.equal(h.status(),'Converted as Client');assert.equal(h.modal(),undefined);assert.equal(h.submitted.length,0);
  await h.submit();assert.equal(h.submitted.length,1);assert.equal(h.submitted[0].leadStatus,'Converted as Client');
  assert.equal(Object.hasOwn(h.submitted[0],'nextPlanDate'),false);
 });
 test(`${role}: No and dismiss restore Work In Progress, retain follow-up, and repeated conversion asks again`,async()=>{
  const h=harness(role);h.fill();h.select('Converted as Client');h.answer('Yes');
  h.select('Converted as Client');assert.ok(h.modal());h.answer('No');
  assert.equal(h.status(),'Work In Progress');assert.equal(h.modal(),undefined);
  h.select('Converted as Client');h.modal().props.onRequestClose();h.render();assert.equal(h.status(),'Work In Progress');
  h.select('Converted as Client');h.nodes().find(node=>node.props?.accessibilityLabel==='Cancel lead conversion').props.onPress();h.render();
  assert.equal(h.status(),'Work In Progress');assert.equal(h.modal(),undefined);
  await h.submit();assert.equal(h.submitted.length,1);assert.equal(h.submitted[0].leadStatus,'Work In Progress');assert.ok(h.submitted[0].nextPlanDate);
 });
}
test('new prospect creation has no conversion dialog or status selector',()=>{
 const h=harness('SALES_MANAGER','new-lead');assert.equal(h.modal(),undefined);assert.equal(h.status(),undefined);
});


for (const role of ['SALES_COORDINATOR', 'RELATIONSHIP_MANAGER', 'SALES_MANAGER']) {
 test(`${role}: not-conducted follow-up matches the locked displayed date and submitted payload`, async () => {
  const h = harness(role); h.fill();
  h.nodes().find(node => node.props?.options?.includes('Visited but Not Met')).props.onChange('Visited but Not Met');
  h.render();
  const followUp = h.nodes().find(node => node.props?.lockedOption);
  assert.equal(followUp.props.lockedOption.label, role === 'SALES_COORDINATOR' ? 'Coming Saturday' : 'Tomorrow');
  assert.equal(followUp.props.value, followUp.props.lockedOption.value);
  await h.submit();
  assert.equal(h.submitted.length, 1);
  assert.equal(h.submitted[0].meetingConducted, 'NOT_CONDUCTED');
  assert.equal(h.submitted[0].nextPlanDate, followUp.props.lockedOption.value);
 });
}
