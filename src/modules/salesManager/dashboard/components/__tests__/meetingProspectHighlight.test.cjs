const { withUiModules } = require('../../../../../testUtils/uiTestModules.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const tasks={},highlights={},conducted={};
new Function('exports','require',compile('src/modules/salesManager/tasks/taskMeetingSelectors.ts'))(tasks,withUiModules(()=>({})));
new Function('exports','require',compile('src/modules/salesManager/dashboard/components/meetingProspectHighlight.ts'))(highlights,withUiModules(name=>name==='./conductedMeetingList'?conducted:tasks));
new Function('exports','require',compile('src/modules/salesManager/dashboard/components/conductedMeetingList.ts'))(conducted,withUiModules(()=>({meetingTitleOrder:()=>1})));

test('active prospects are unmarked; converted, removed and missing prospects have specific badges',()=>{
 const leads=[{leadId:1,leadCode:'A',leadStatus:'NEW'},{leadId:2,leadStatus:'CONVERTED'},
  {leadId:3,leadStatus:'REMOVED'},{leadId:4,leadStatus:'NOT_INTERESTED'}];
 const badge=highlights.createMeetingProspectHighlighter(leads,[],true);
 assert.equal(badge({leadId:1}),undefined);
 assert.equal(badge({leadCode:'A'}),undefined);
 assert.equal(badge({leadId:2}).label,'Converted client');
 assert.equal(badge({leadId:3}).label,'Removed prospect');
 assert.equal(badge({leadId:4}).label,'Not interested');
 assert.equal(badge({leadId:5}).label,'Not in current prospect list');
});
test('a current actionable meeting is included in All Prospect even without a directory row',()=>{
 const current=[{leadId:5,meetingStatus:'SCHEDULED',meetingType:'FOLLOW_UP'},
  {leadId:6,meetingStatus:'COMPLETED'}, {leadId:7,meetingStatus:'SCHEDULED',meetingType:'INTRO'},
  {leadId:8,meetingStatus:'SCHEDULED',meetingType:'FOLLOW_UP',leadStatus:'REMOVED'}];
 const badge=highlights.createMeetingProspectHighlighter([],current,true);
 assert.equal(badge({leadId:5}),undefined);
 for(const leadId of [6,7,8])assert.ok(badge({leadId}));
});
test('incomplete snapshots never label prospects as missing, and phone-only history matches cautiously',()=>{
 const lead={leadId:1,mobileNumber:'+91 98765 43210',leadStatus:'NEW'};
 assert.equal(highlights.createMeetingProspectHighlighter([],[],false)({leadId:5}),undefined);
 assert.equal(highlights.createMeetingProspectHighlighter([lead],[],true)({mobileNumber:'+919876543210'}),undefined);
 assert.ok(highlights.createMeetingProspectHighlighter([lead],[],true)({leadId:99,mobileNumber:'+919876543210'}));
});
test('83 historical prospects versus 80 active prospects highlights the same three in each applicable meeting bar',()=>{
 const active=Array.from({length:80},(_,leadId)=>({leadId,leadStatus:'NEW'}));
 const leads=[...active,{leadId:80,leadStatus:'CONVERTED'},{leadId:81,leadStatus:'REMOVED'}];
 const records=Array.from({length:83},(_,leadId)=>({meetingCode:`M${leadId}`,leadId,verificationStatus:'VERIFIED',meetingConducted:'CONDUCTED'}));
 records.push(...records.filter(row=>row.leadId>=80||row.leadId<10).map(row=>({...row,meetingCode:`${row.meetingCode}-2`})));
 const badge=highlights.createMeetingProspectHighlighter(leads,[],true);
 assert.equal(conducted.getLeadsByCompletedMeetingCount(records,1).length,83);
 assert.deepEqual(highlights.getOutsideProspectMeetingCounts(records,leads,[],true),[3,3,0,0,0,0,0,0,0,0]);
 assert.ok(highlights.getOutsideProspectMeetingCounts(records,leads,[],false).every(value=>value===null));
 for(const number of [1,2]){
  const matching=conducted.getLeadsByCompletedMeetingCount(records,number);
  assert.deepEqual(matching.filter(row=>badge(row)).map(row=>row.leadId),[80,81,82]);
 }
});
test('meeting list renders a visible historical badge and highlighted record count',()=>{
 const screenSource=fs.readFileSync('src/modules/salesManager/dashboard/components/DashboardListScreen.tsx','utf8');
 const output=ts.transpileModule(screenSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const element=(type,props)=>({type,props});
 const mocks={
  react:{useEffect(){},useMemo:fn=>fn(),useRef:current=>({current}),useState:initial=>[initial,()=>{}]},
  'react/jsx-runtime':{jsx:element,jsxs:element},
  'react-native':{View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:1280})},
  'react-native-paper':{Icon:'Icon'},
  '../../../../theme/theme':{theme:{colors:{},spacing:{},radius:{},shadow:{}}},
  '../meetingStatusListUtils':{paginateMeetingStatusListItems:items=>({items,currentPage:0,totalPages:1})},
 };
 const screen={};
 new Function('exports','require',output)(screen,withUiModules(name=>mocks[name]??{}));
 const item={id:'lead-82',primaryText:'Historical lead',secondaryText:'At least 1 meetings conducted',dateLabel:'01 Dec 2026',period:'lastMonth',historyBadge:{label:'Not in current prospect list',reason:'Only in history'}};
 const tree=screen.DashboardListScreen({list:{id:'meeting-number-list',title:'Meetings',items:[item],accentColor:'#2563EB'},externalState:{loading:false,error:null},onBack(){}});
 const nodes=[];
 function visit(node){if(Array.isArray(node))return node.forEach(visit);if(!node||typeof node!=='object')return;nodes.push(node);visit(node.props?.children);}
 visit(tree);
 assert.ok(nodes.some(node=>node.props?.children==='Not in current prospect list'));
 assert.ok(nodes.some(node=>node.props?.children==='1 record is outside active prospects. Highlighted below.'));
 assert.ok(nodes.some(node=>Array.isArray(node.props?.style)&&node.props.style.some(style=>style?.borderLeftColor==='#D99A20')));
});

test('active graph filtering excludes converted, removed and unmatched history without scheduled-meeting fallback',()=>{
 const leads=[{leadId:1,leadCode:'A',leadStatus:'NEW'},{leadId:2,leadStatus:'CONVERTED'},{leadId:3,leadStatus:'REMOVED'},{leadId:4,mobileNumber:'9876543210',leadStatus:'NEW'}];
 const rows=[{meetingCode:'ACTIVE',leadCode:'A'},{meetingCode:'CONVERTED',leadId:2},{meetingCode:'REMOVED',leadId:3},{meetingCode:'HISTORY',leadId:99},{meetingCode:'PHONE',mobileNumber:'98765 43210'}];
 assert.deepEqual(highlights.filterActiveProspectMeetings(rows,leads).map(x=>x.meetingCode),['ACTIVE','PHONE']);
 assert.deepEqual(highlights.filterActiveProspectMeetings(rows,[]),[]);
});
