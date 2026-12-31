const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../../salesTeam/__tests__/loadTs.cjs');

function header(width){
 const slots=[];let cursor=0;
 const Picker=()=>null;Picker.Item='PickerItem';
 const render=loadTs('src/screens/salesCoordinator/components/AssignedLeads.tsx',{
  react:{useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return[slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];}},
  'react-native':{StyleSheet:{create:value=>value},useWindowDimensions:()=>({width}),Platform:{OS:'web'},View:'View',Text:'Text',Modal:'Modal'},
  'react-native-paper':{Icon:'Icon'},
  '@react-native-picker/picker':{Picker},
  'src/theme/ThemeProvider.tsx':{useAppTheme:()=>({isDark:false})},
  'src/components/ui/SearchField.tsx':{SearchField:'SearchField'},
  'src/components/VerificationDropdown.tsx':{VerificationDropdown:'VerificationDropdown'},
  'src/screens/salesCoordinator/components/EmployeeCodeDropdown.tsx':{},
  'src/screens/salesCoordinator/components/CoordinatorCalendars.tsx':{},
  'src/screens/salesCoordinator/components/CoordinatorControls.tsx':{},
  'src/screens/salesCoordinatorStyles.ts':{styles:{}},
 }).HeaderLeadFilters;
 return props=>{cursor=0;return render(props);};
}
function nodes(node){
 if(!node||typeof node!=='object')return[];
 if(Array.isArray(node))return node.flatMap(nodes);
 return[node,...nodes(node.props?.children)];
}
for(const width of [390,1440])test(`${width}px: a newly loaded SM appears automatically in the selected coordinator's Sales Person options`,()=>{
 const render=header(width),changed=[],coordinatorChanges=[];
 const props={leads:[],coordinatorFilter:'Aarti Kumari',setCoordinatorFilter:value=>coordinatorChanges.push(value),salesPersonFilter:'',setSalesPersonFilter:value=>changed.push(value),dateRange:{from:'',to:''},setDateRange:()=>{},search:'',setSearch:()=>{}};
 const options=tree=>nodes(tree).flatMap(node=>node.props?.options??(node.type==='PickerItem'?[{label:node.props.label,value:node.props.value}]:[]));
 assert.ok(!options(render(props)).some(option=>option.value==='New Sales Manager'));
 const toggle=nodes(render(props)).find(node=>node.props?.accessibilityLabel==='Toggle assigned lead filters');
 toggle?.props.onPress();
 const leads=[{assignedEmployeeName:'New Sales Manager',assignedByEmployeeName:'Aarti Kumari'},
  {assignedEmployeeName:'Another Manager',assignedByEmployeeName:'Samridhi Saini'},
  {assignedEmployeeName:'Existing Manager',assignedByEmployeeName:'Paulmi Sen'},
  {assignedEmployeeName:'Rajat Gupta',assignedByEmployeeName:'Samridhi Saini'}];
 const tree=render({...props,leads});
 const values=options(tree).map(option=>option.value);
 assert.ok(!values.includes('Paulmi Sen'),'Paulmi is excluded from coordinator options only');
 assert.ok(values.includes('New Sales Manager'));
 assert.ok(values.includes('Rajat Gupta'),'existing team-transfer override is preserved');
 // Coordinator options also include Samridhi, but her unassigned-to-Aarti salesperson does not.
 assert.ok(!values.includes('Another Manager'));
 const dropdown=nodes(tree).find(node=>node.props?.label==='Filter by salesperson');
 assert.equal(dropdown.type,'VerificationDropdown');
 assert.equal(dropdown.props.disabled,false);
 if(width>=760)assert.equal(dropdown.props.compact,true);
 dropdown.props.onChange('New Sales Manager');
 assert.deepEqual(changed,['New Sales Manager']);
 nodes(tree).find(node=>node.props?.label==='Filter by coordinator').props.onChange('Samridhi Saini');
 assert.deepEqual(coordinatorChanges,['Samridhi Saini']);
 assert.deepEqual(changed,['New Sales Manager','']);
 assert.equal(nodes(render({...props,coordinatorFilter:''})).find(node=>node.props?.label==='Filter by salesperson').props.disabled,true);
});
