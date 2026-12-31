const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../../salesTeam/__tests__/loadTs.cjs');
const {installAssignmentPasteGuard}=loadTs('src/screens/salesCoordinator/assignmentManualEntry.ts');

function root(){
 const listeners=new Map();
 return{listeners,addEventListener:(type,fn,capture)=>{assert.equal(capture,true);listeners.set(type,fn);},
  removeEventListener:(type,fn,capture)=>{assert.equal(capture,true);assert.equal(listeners.get(type),fn);listeners.delete(type);}};
}
function event(more={}){
 return{target:{matches:()=>true},defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...more};
}
test('PC assignment paste, context-menu/mobile-browser paste, drag/drop and paste shortcuts are cancelled before insertion',()=>{
 const node=root();installAssignmentPasteGuard(node);
 for(const [type,more] of [['paste',{}],['drop',{}],['beforeinput',{inputType:'insertFromPaste'}],
  ['beforeinput',{inputType:'insertFromPasteAsQuotation'}],['beforeinput',{inputType:'insertFromDrop'}],
  ['keydown',{key:'v',ctrlKey:true}],['keydown',{key:'V',metaKey:true}],['keydown',{key:'Insert',shiftKey:true}]]){
  const input=event(more);node.listeners.get(type)(input);assert.equal(input.defaultPrevented,true,type);
 }
});
test('normal typing, deletion, composition, copy and undo remain available; other fields are unaffected and cleanup removes listeners',()=>{
 const node=root(),cleanup=installAssignmentPasteGuard(node);
 for(const [type,more] of [['beforeinput',{inputType:'insertText'}],['beforeinput',{inputType:'insertCompositionText'}],
  ['beforeinput',{inputType:'deleteContentBackward'}],['keydown',{key:'c',ctrlKey:true}],['keydown',{key:'z',metaKey:true}],['keydown',{key:'Backspace'}]]){
  const input=event(more);node.listeners.get(type)(input);assert.equal(input.defaultPrevented,false,type);
 }
 for(const type of ['paste','drop']){
  const other=event({target:{matches:()=>false}});node.listeners.get(type)(other);assert.equal(other.defaultPrevented,false);
 }
 cleanup();assert.equal(node.listeners.size,0);
});

function nodes(node){if(!node||typeof node!=='object')return[];return Array.isArray(node)?node.flatMap(nodes):[node,...nodes(node.props?.children)];}
for(const platform of ['web','android','ios'])test(`${platform}: only PC assignment text entries are marked; typing and mobile validation remain controlled`,()=>{
 const node=root(),effects=[];
 let form={clientName:'',mobileNumber:'',location:'',clinicAddress:'',speciality:'',bestTimeForMeeting:'',salesPersonEmployeeCode:'',assignedAt:''};
 const {AssignLeadForm}=loadTs('src/screens/salesCoordinator/components/AssignedLeads.tsx',{
  react:{useState:value=>[value,()=>{}],useRef:()=>({current:node}),useEffect:effect=>effects.push(effect)},
  'react-native':{Platform:{OS:platform},StyleSheet:{create:value=>value},useWindowDimensions:()=>({width:1440}),View:'View',Text:'Text'},
  'react-native-paper':{Icon:'Icon'},
  'src/theme/ThemeProvider.tsx':{useAppTheme:()=>({isDark:false})},
  'src/components/ui/SearchField.tsx':{},
  'src/components/VerificationDropdown.tsx':{},
  'src/screens/salesCoordinator/components/EmployeeCodeDropdown.tsx':{EmployeeCodeDropdown:'EmployeeCodeDropdown'},
  'src/screens/salesCoordinator/components/CoordinatorCalendars.tsx':{CompactAssignmentCalendar:'Calendar'},
  'src/screens/salesCoordinator/components/CoordinatorControls.tsx':{},
  'src/screens/salesCoordinatorStyles.ts':{styles:{}},
 });
 const tree=AssignLeadForm({compact:false,form,setForm:update=>{form=update(form);},assigning:false,message:null,salesPersonNamesByCode:new Map(),onSubmit:()=>{}});
 const fields=nodes(tree).filter(item=>item.props?.nativeID?.startsWith('pc-assignment-entry-'));
 assert.equal(fields.length,5);
 for(const field of fields){assert.equal(field.props.contextMenuHidden,platform!=='web');assert.equal(field.props.autoComplete,'off');}
 fields.find(field=>field.props.nativeID.endsWith('clientName')).props.onChangeText('Typed Client');assert.equal(form.clientName,'Typed Client');
 fields.find(field=>field.props.nativeID.endsWith('mobileNumber')).props.onChangeText('98a7654321099');assert.equal(form.mobileNumber,'9876543210');
 const cleanup=effects[0]();assert.equal(node.listeners.size,platform==='web'?4:0);cleanup?.();assert.equal(node.listeners.size,0);
});
