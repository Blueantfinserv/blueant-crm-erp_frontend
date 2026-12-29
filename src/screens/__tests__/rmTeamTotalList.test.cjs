const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../salesTeam/__tests__/loadTs.cjs');
const members=[{employeeId:1,employeeCode:'RM1',roleCode:'RELATIONSHIP_MANAGER'},{employeeId:2,employeeCode:'SC2',roleCode:'SALES_COORDINATOR'}];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function harness({clients={content:[],totalElements:0,totalPages:0},prospects={content:[],totalElements:0,totalPages:0},failure,width=1400,defer=false}={}){
 const states=[],effects=[],requests=[];let cursor=0;
 const {RmTeamTotalListScreen}=loadTs('src/screens/RmTeamTotalListScreen.tsx',{
  react:{useState:initial=>{const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],value=>states[i]=typeof value==='function'?value(states[i]):value]},useEffect:effect=>effects.push(effect)},
  'react-native':{View:'View',Text:'Text',Pressable:'Button',FlatList:'FlatList',ScrollView:'ScrollView',ActivityIndicator:'Spinner',StyleSheet:{create:value=>value},useWindowDimensions:()=>({width})},
  'react-native-paper':{Icon:'Icon'},
  'src/screens/salesTeam/TeamRecordsListLayout.tsx':{TeamListSearchField:'SearchField',TeamRecordsListLayout:layoutProps=>({type:'TeamRecordsListLayout',props:{...layoutProps,children:[layoutProps.filters,layoutProps.children]}}),teamRecordsListStyles:{mobileControl:{width:'100%'},gridRow:{gap:8},list:{flex:1},listContent:{padding:10},mobileListContent:{paddingHorizontal:18},cardCell:{flex:1}}},
  'src/components/SalesManagerFilter.tsx':{SalesManagerFilter:'SalesManagerFilter'},
  'src/components/ui/SearchField.tsx':{SearchField:'SearchField'},
  'src/modules/salesManager/tasks/components/SalesTaskCard.tsx':{SalesTaskCard:'SalesTaskCard'},
  'src/screens/salesTeam/useMappedRmTeam.ts':{useMappedRmTeam:()=>({members,loading:false,error:null})},
  'src/screens/salesTeam/rmTeamListRecords.ts':{mapRmTeamClient:client=>({task:{id:client.clientCode,name:client.clientName,clientId:client.clientId,taskKind:'CLIENT',phone:''},assignedTo:client.currentRmName??client.currentScName??''})},
  'src/screens/salesTeam/taskMapper.ts':{mapTeamProspectToSalesTask:lead=>({id:lead.leadCode,name:lead.clientName,taskKind:'LEAD',phone:lead.mobileNumber??''})},
  'src/api/meeting.ts':{meetingApi:Object.fromEntries([['getRmTlClients',clients],['getRmTlProspects',prospects]].map(([method,response])=>[method,(...args)=>new Promise((resolve,reject)=>{
   requests.push({method,args,resolve,reject});if(!defer){if(failure)reject(new Error(failure));else resolve({data:response})}
  })]))},
 });
 return{effects,requests,render:input=>{cursor=0;return RmTeamTotalListScreen({userId:86,kind:'clients',onBack(){},onOpenDetails(){},...input})},fetch:()=>effects.at(-1)(),searchEffect:()=>effects.at(-2)()};
}
function nodes(node){if(!node||typeof node!=='object')return[];if(Array.isArray(node))return node.flatMap(nodes);return[node,...nodes(node.props?.children)]}
function text(node){if(Array.isArray(node))return node.map(text).join(' ');if(typeof node==='string'||typeof node==='number')return String(node);return node&&typeof node==='object'?text(node.props?.children):''}
const cards=tree=>{
 return cardCells(tree).map(cell=>cell.props.children);
};
const cardCells=tree=>{
 const list=nodes(tree).find(node=>node.type==='FlatList');
 return list?.props.data.map((item,index)=>list.props.renderItem({item,index}))??[];
};
test('client cards reuse RM/SC component with SC scope and server global count',async()=>{
 const h=harness({clients:{content:[{clientId:10,clientCode:'C10',clientName:'Client Ten',currentScId:2,currentScName:'SC Two'}],totalElements:1275,totalPages:26}});let opened;
 const props={employeeId:2,onOpenDetails:task=>opened=task};h.render(props);h.fetch();await settle();const tree=h.render(props);
 assert.equal(h.requests[0].method,'getRmTlClients');assert.deepEqual(h.requests[0].args[0],{page:0,size:50,scId:2});
 assert.equal(cards(tree).length,1);assert.equal(cards(tree)[0].props.actionMode,'details');assert.equal(cards(tree)[0].props.meetingCountAvailable,false);
 assert.equal(cards(tree)[0].props.assignedToLabel,'Assigned To');assert.equal(cards(tree)[0].props.width,'100%');assert.equal(tree.props.recordsLabel,'1,275 records');
 assert.deepEqual(cardCells(tree)[0].props.style,[{flex:1},{maxWidth:'33.333333333333336%'}]);
 assert.equal(tree.props.headerAction,undefined);
 cards(tree)[0].props.onOpenDetails(cards(tree)[0].props.task);assert.equal(opened.clientId,10);
});
test('Not Met cards request the matching recency window from the client directory',async()=>{
 for(const [kind,weeks,title] of [['notMet8w',8,'Not Met (8w)'],['notMet12w',12,'Not Met (12w)']]){
  const h=harness();h.render({kind,employeeId:1});h.fetch();await settle();
  assert.equal(h.requests[0].method,'getRmTlClients');
  assert.deepEqual(h.requests[0].args[0],{page:0,size:50,contactFilter:'NOT_MET',notMetWeeks:weeks,rmId:1});
  assert.equal(h.render({kind}).props.title,title);
 }
});
test('Met Last Week list uses the dedicated backend contact filter and selected RM/SC',async()=>{
 const h=harness();h.render({kind:'metLastWeek',employeeId:2});h.fetch();await settle();
 assert.equal(h.requests[0].method,'getRmTlClients');
 assert.deepEqual(h.requests[0].args[0],{page:0,size:50,contactFilter:'MET_LAST_WEEK',scId:2});
 assert.equal(h.render({kind:'metLastWeek'}).props.title,'Met Last Week');
});
test('prospect cards retain separate RM hierarchy filters and phone layout',async()=>{
 const h=harness({width:390,prospects:{content:[{leadId:3,leadCode:'L3',clientName:'Prospect Three',assignedEmployeeName:'RM One'}],totalElements:2,totalPages:1}});
 h.render({kind:'prospects',employeeId:1});h.fetch();await settle();const tree=h.render({kind:'prospects',employeeId:1});
 assert.deepEqual(h.requests[0].args[0],{rmEmployeeId:1});assert.equal(h.requests[0].args[1],0);assert.equal(h.requests[0].args[2],50);
 assert.equal(cards(tree)[0].props.width,'100%');assert.equal(cards(tree)[0].props.assignedTo,'RM One');assert.deepEqual(cardCells(tree)[0].props.style,[{flex:1},{maxWidth:'100%'}]);assert.equal(tree.props.recordsLabel,'2 records');
});
test('pagination loads one requested page instead of the entire directory',async()=>{
 const h=harness({clients:{content:[],totalElements:150,totalPages:3}});h.render();h.fetch();await settle();
 h.render().props.onPageChange(1);h.render();h.fetch();await settle();
 assert.equal(h.requests.length,2);assert.equal(h.requests[1].args[0].page,1);
});
test('search is server-side, debounced, and resets pagination',async()=>{
 const h=harness();h.render();h.fetch();await settle();nodes(h.render().props.filters).find(node=>node.props?.accessibilityLabel==='Search clients').props.onChangeText('Dr Example');
 h.render();const stop=h.searchEffect();assert.equal(h.requests.length,1);await new Promise(resolve=>setTimeout(resolve,320));
 h.render();h.fetch();await settle();assert.deepEqual(h.requests[1].args[0],{page:0,size:50,search:'Dr Example'});stop();
});
test('backend denial and invalid scope/page metadata are explicit; no partial records are shown',async()=>{
 for(const config of [{failure:'Access Denied'},{clients:{content:[{clientId:2,clientCode:'C2',currentScId:99}],totalElements:1,totalPages:1}},{clients:{content:[],pageNumber:7,totalElements:1,totalPages:1}}]){
  const h=harness(config);h.render({employeeId:2});h.fetch();await settle();const tree=h.render({employeeId:2});assert.equal(cards(tree).length,0);assert.match(tree.props.error,/Access Denied|outside the selected member scope|pagination information is unavailable|different list page/);
 }
});
test('aborted list requests cannot show records after navigation or a scope change',async()=>{
 const h=harness({defer:true});h.render({employeeId:1});const stop=h.fetch();stop();h.requests[0].resolve({data:{content:[{clientCode:'OLD',clientId:1,currentRmId:1}],totalElements:1,totalPages:1}});await settle();
 assert.equal(cards(h.render({employeeId:2})).length,0);assert.equal(h.requests[0].args[1].aborted,true);
});
test('Entire Team uses authorized backend scope and does not load records on the wrong endpoint',async()=>{
 const h=harness();h.render();h.fetch();await settle();assert.deepEqual(h.requests[0].args[0],{page:0,size:50});assert.equal(h.requests.length,1);
});
