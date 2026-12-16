const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../salesTeam/__tests__/loadTs.cjs');
const selectors = loadTs('src/screens/salesTeam/taskSelectors.ts');
const now = new Date('2026-12-16T10:00:00+05:30');
const records = [
 {leadId:1,clientName:'Today Lead',assignedSalesPersonId:10,assignedEmployeeName:'SM A',assignmentDate:'2026-12-15',nextFollowupDate:'2026-12-16'},
 {leadId:2,clientName:'Pending Lead',assignedSalesPersonId:20,assignedEmployeeName:'SM B',assignmentDate:'2026-12-10',activeMeetingCode:'M2',activeMeetingStatus:'SCHEDULED',activeMeetingTitle:'2nd Meeting',dueDate:'2026-12-15',lastVerifiedDate:'2026-12-10'},
 {leadId:3,clientName:'Overdue Lead',assignedSalesPersonId:10,assignedEmployeeName:'SM A',assignmentDate:'2026-10-24',lastUpdatedDate:'2026-12-12'},
 {leadId:4,clientName:'Future Lead',assignedSalesPersonId:20,assignedEmployeeName:'SM B',assignmentDate:'2026-12-15',nextFollowupDate:'2026-12-19'},
];
function harness(file, source = {prospects:records,day:'2026-12-16',loading:false,error:null,reload:()=>{}}, clientSnapshot = {records:[{leadId:10,clientCode:'CLIENT10',clientName:'Converted Client',clientCreatedDate:'2026-12-15',assignedSalesPersonId:10,assignedEmployeeName:'Current SM',leadStatus:'CONVERTED',lastRemarks:'Converted successfully'}],members:[{employeeId:10,employeeName:'Current SM',roleCode:'SALES_MANAGER'}],loading:false,error:null,reload:()=>{}}, width = 1400) {
 const effects=[],states=[],meetingCalls=[],clientCalls=[],joinedMetricCalls=[],joinedMetricCache=new Map();let cursor=0;const node=(type,props)=>({type,props});
 const meetingPerformance={meetingCounts:Array(10).fill(1),outsideMeetingCounts:Array(10).fill(0),totalMeetingCount:4,conductedMeetings:[{meetingCode:'TEAM-M1',meetingDate:'2026-11-15'}],meetingsByCount:Array.from({length:10},()=>[]),loading:false,error:null,retry:()=>{}};
 const deps={react:{useState:initial=>{const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useEffect:effect=>effects.push(effect),useMemo:fn=>fn()},'react/jsx-runtime':{jsx:node,jsxs:node},'react-native':Object.assign(Object.fromEntries(['View','Text','Pressable','TextInput','FlatList','ActivityIndicator'].map(x=>[x,x])),{StyleSheet:{create:x=>x},useWindowDimensions:()=>({width})}),'react-native-paper':{Icon:'Icon'},
 'src/screens/salesTeam/useTeamCreatedClients.ts':{useTeamCreatedClients:()=>clientSnapshot},
 'src/screens/salesTeam/useTeamProspects.ts':{useTeamProspects:()=>source},
 'src/screens/salesTeam/useTeamMeetingPerformance.ts':{useTeamMeetingPerformance:()=>meetingPerformance},
 'src/screens/salesTeam/teamTrendSelectors.ts':{buildTeamWeeklyTrends:()=>({clients:{points:[],growth:null},meetings:{points:[],growth:null}})},
 'src/screens/salesTeam/teamJoinedLeadSelectors.ts':{buildTeamJoinedLeadMetrics:(...args)=>{joinedMetricCalls.push(args);return[]},cacheTeamJoinedLeadMetrics:(identity,metrics)=>joinedMetricCache.set(identity,metrics),getCachedTeamJoinedLeadMetrics:identity=>joinedMetricCache.get(identity)??null},
 'src/screens/salesTeam/teamProspectStore.ts':{teamProspectScope:userId=>`test-scope:${userId}`},
 'src/screens/salesTeam/TeamWeeklyTrends.tsx':{TeamWeeklyTrends:'TeamWeeklyTrends'},
 'src/screens/salesTeam/TeamMeetingsCard.tsx':{TeamMeetingsCard:'TeamMeetingsCard'},
 'src/screens/salesTeam/TeamProspectMeetingCount.tsx':{TeamProspectMeetingCount:'TeamProspectMeetingCount'},
 'src/components/LoadingSkeleton.tsx':{LoadingSkeleton:'LoadingSkeleton',SkeletonBlock:'SkeletonBlock'},
 'src/screens/salesTeam/taskSelectors.ts':{teamTaskBuckets:rows=>selectors.teamTaskBuckets(rows,now),teamCalendarDate:()=> '2026-12-16'},
 'src/components/SalesManagerFilter.tsx':{SalesManagerFilter:'SalesManagerFilter'},
 'src/modules/salesManager/dashboard/components/TodayOverviewCard.tsx':{RankBlock:'RankBlock'},
 'src/modules/salesManager/tasks/components/SalesTaskCard.tsx':{SalesTaskCard:'SalesTaskCard'},
 'src/api/meeting.ts':{meetingApi:{getTeamConversions:async(...args)=>{clientCalls.push(args);return{data:{content:[{leadId:10,clientCode:'CLIENT10',clientName:'Converted Client',convertedAt:'2026-12-15T12:00:00',convertedEmployeeName:'Original SM',assignedEmployeeName:'Current SM',leadStatus:'CONVERTED',lastRemarks:'Converted successfully'}],totalElements:1,totalPages:1}}},getTeamConductedMeetings:async(...args)=>{meetingCalls.push(args);return{data:{content:[{leadId:9,meetingCode:'MC9',clientName:'Conducted Lead',meetingDate:'2026-12-15',nextMeetingDate:'2026-12-20',assignedEmployeeName:'SM A',meetingRemarks:'Portfolio review',meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'}],totalElements:1,totalPages:1}}},getTeamThisWeekProspects:()=>{throw new Error('Weekly backend bucket must not be called')},getSalesTeamMembers:async()=>({data:[{employeeId:10,employeeName:'SM A',roleCode:'SALES_MANAGER'},{employeeId:20,employeeName:'SM B',roleCode:'SALES_MANAGER'}]})}},
 'src/modules/salesManager/dashboard/greeting.ts':{dashboardGreeting:()=> 'Good Evening',nextGreetingDelay:()=>1000},'src/theme/theme.ts':{theme:{colors:{text:'#123'},spacing:{sm:8,xs:4},radius:{lg:20},shadow:{card:{}}}}};
 const output=loadTs(file,deps);
 return {effects,states,meetingCalls,clientCalls,joinedMetricCalls,joinedMetricCache,meetingPerformance,clientSnapshot,render:props=>{cursor=0;return Object.values(output)[0](props)}};
}
const props={user:{id:81,fullName:'Alok Kumar'},onOpenProspects:()=>{},onOpenTask:()=>{},onOpenMeetingCount:()=>{},onOpenJoinedLeads:()=>{}};
function find(node,type){if(!node||typeof node!=='object')return null;if(node.type===type)return node;for(const child of [node.props?.children].flat(Infinity)){const result=find(child,type);if(result)return result}return null}
function textContent(node){if(Array.isArray(node))return node.map(textContent).join(' ');if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return '';return textContent(node.props?.children)}
function getScorecard(tree){return tree.props.children[1]}
function getTeamMetricCards(tree){return getScorecard(tree).props.children[1].props.children[0].props.children}
test('Dashboard cards derive Today, Pending and Overdue from the same complete team list',()=>{
 let opened;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render({...props,onOpenTask:mode=>opened=mode});const cards=tree.props.children[0].props.children[1];
 assert.equal(cards.length,5);assert.deepEqual(cards.slice(0,4).map(card=>card.props.children[1].props.children),['4','1','1','1']);
 for(const [index,mode] of [[1,'today'],[2,'pending'],[3,'overdue']]){cards[index].props.onPress();assert.equal(opened,mode)}
});
test('No partial counts: initial fetch shows loading and errors offer retry',()=>{
 let retries=0;const source={prospects:null,day:'2026-12-16',loading:true,error:null,reload:()=>retries++};const h=harness('src/screens/SalesTeamLeaderDashboard.tsx',source);
 let cards=h.render(props).props.children[0].props.children[1];assert.ok(cards.slice(0,4).every(card=>card.props.children[1].type==='LoadingSkeleton'));
 source.loading=false;source.error='Could not load all pages';cards=h.render(props).props.children[0].props.children[1];assert.ok(cards.slice(0,4).every(card=>card.props.children[1].props.children==='Retry'));cards[0].props.onPress();assert.equal(retries,1);
});
test('Empty complete list shows zero; background refresh preserves existing values',()=>{
 for(const [prospects,expected] of [[[],['0','0','0','0']],[records,['4','1','1','1']]]){
  const h=harness('src/screens/SalesTeamLeaderDashboard.tsx',{prospects,day:'2026-12-16',loading:true,error:null,reload:()=>{}});const cards=h.render(props).props.children[0].props.children[1];assert.deepEqual(cards.slice(0,4).map(card=>card.props.children[1].props.children),expected);
 }
});
test('Each card opens a matching local list and Details reuses the selected meeting identity',()=>{
 for(const mode of ['all','today','pending','overdue']){
  let opened;const h=harness('src/screens/SalesTeamProspectsScreen.tsx');const tree=h.render({mode,userId:81,onBack:()=>{},onOpenDetails:task=>opened=task});const list=find(tree,'FlatList');assert.equal(list.props.numColumns,3);assert.equal(list.props.data.length,mode==='all'?4:1);
  const item=list.props.data[0];const row=list.props.renderItem({item,index:0});const card=row.props.children;assert.equal(card.type,'SalesTaskCard');assert.equal(card.props.actionMode,'details');assert.equal(card.props.assignedTo,item.assignedEmployeeName);assert.equal(card.props.width,'100%');assert.equal(card.props.onUpdateMeeting,undefined);card.props.onOpenDetails(card.props.task);assert.equal(opened.leadId,item.leadId);if(mode==='pending'){assert.equal(opened.id,'M2');assert.equal(opened.meetingCode,'M2');assert.equal(opened.taskKind,'MEETING')}
 }
});
test('Search and SM filter apply to the loaded bucket without fetching more list pages',()=>{
 const h=harness('src/screens/SalesTeamProspectsScreen.tsx');const p={mode:'all',userId:81,onBack:()=>{},onOpenDetails:()=>{}};h.render(p);h.states[1]='lead';h.states[2]='20';const list=find(h.render(p),'FlatList');assert.deepEqual(list.props.data.map(item=>item.leadId),[2,4]);h.states[1]='future';assert.deepEqual(find(h.render(p),'FlatList').props.data.map(item=>item.leadId),[4]);
});

test('This Week Task card opens its own list with a count independent of next follow-up',()=>{
 let opened;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const cards=h.render({...props,onOpenTask:mode=>opened=mode}).props.children[0].props.children[1];assert.equal(cards[4].props.children[0].props.children[1].props.children,'This Week Task');assert.equal(cards[4].props.children[1].props.children,'4');cards[4].props.onPress();assert.equal(opened,'week');
});
test('This Week card and list share frontend last-updated/conducted selection without weekly API calls',()=>{
 const source={prospects:[
  {leadId:1,clientName:'Exclude',lastUpdatedDate:'2026-12-07',completedMeetingsCount:1},
  {leadId:2,clientName:'Future plan',lastUpdatedDate:'2026-12-05',completedMeetingsCount:2,nextFollowupDate:'2099-01-01'},
  {leadId:3,clientName:'Never met',lastUpdatedDate:'2026-12-12',completedMeetingsCount:0},
 ],day:'2026-12-16',loading:false,error:null,reload:()=>{}};
 const dashboard=harness('src/screens/SalesTeamLeaderDashboard.tsx',source);assert.equal(dashboard.render(props).props.children[0].props.children[1][4].props.children[1].props.children,'2');
 const h=harness('src/screens/SalesTeamProspectsScreen.tsx',source);const list=find(h.render({mode:'week',userId:81,onBack:()=>{},onOpenDetails:()=>{}}),'FlatList');assert.deepEqual(list.props.data.map(item=>item.leadId),[2,3]);
});

test('Number of Meetings card sits below the overview and opens the selected conducted period',()=>{
 let selected;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render({...props,onOpenMeetings:period=>selected=period});const meetingCard=getTeamMetricCards(tree)[0];assert.equal(meetingCard.type,'TeamMeetingsCard');assert.equal(meetingCard.props.userId,81);assert.equal(meetingCard.props.day,'2026-12-16');meetingCard.props.onOpen('last4Weeks');assert.equal(selected,'last4Weeks');
});

test('Conducted meeting drilldown loads one selected page and reuses Details with correct dates/remarks',async()=>{
 let opened;const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');const p={period:'last4Weeks',onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:task=>opened=task};h.render(p);const cleanups=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.meetingCalls.length,1);assert.deepEqual(h.meetingCalls[0].slice(0,3),[{fromDate:'2026-11-19',toDate:'2026-12-16'},0,50]);const list=find(h.render(p),'FlatList');assert.equal(list.props.data.length,1);const card=list.props.renderItem({item:list.props.data[0],index:0}).props.children;assert.equal(card.type,'SalesTaskCard');assert.equal(card.props.task.remarks,'Portfolio review');assert.equal(card.props.task.lastUpdated,'15 Dec');assert.equal(card.props.task.nextFollowUpDate,'20 Dec');card.props.onOpenDetails(card.props.task);assert.equal(opened.meetingCode,'MC9');cleanups.forEach(fn=>fn?.());assert.equal(h.meetingCalls[0][3].aborted,true);
});
test('Meetings and clients headers replace period badges with search and manager filter',()=>{
 for(const kind of ['meetings','clients']){
  const tree=harness('src/screens/SalesTeamMeetingsScreen.tsx').render({kind,period:'last4Weeks',onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:()=>{}});
  const header=tree.props.children[0],content=textContent(header);
  assert.ok(find(header,'TextInput'));
  assert.ok(find(header,'SalesManagerFilter'));
  assert.doesNotMatch(content,/Today|This Week|Last 4 Weeks/);
 }
});

test('Clients Made card sits directly below Meetings and opens its conversion period',()=>{
 let selected;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render({...props,onOpenClients:period=>selected=period});const cards=getTeamMetricCards(tree);assert.equal(cards.length,2);assert.equal(cards[0].type,'TeamMeetingsCard');assert.equal(cards[1].type,'TeamMeetingsCard');assert.equal(cards[1].props.kind,'clients');cards[1].props.onOpen('today');assert.equal(selected,'today');
});
test('Sales Scorecard places team-wide meeting performance beside the two summary cards',()=>{
 let selected;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render({...props,onOpenMeetingCount:number=>selected=number});const section=getScorecard(tree);const row=section.props.children[1];const chart=row.props.children[1].props.children;assert.equal(section.props.children[0].props.children[1].props.children,'Sales Scorecard');assert.equal(chart.type,'TeamProspectMeetingCount');assert.equal(chart.props.performance.meetingCounts[0],1);assert.equal(chart.props.performance.conductedMeetings[0].meetingCode,'TEAM-M1');assert.equal(chart.props.prospects,records);assert.equal(typeof chart.props.onOpenMeetingCount,'function');chart.props.onOpenMeetingCount(3);assert.equal(selected,3);assert.equal(row.props.children[0].props.children.length,2);
});
test('Client and meeting trend cards render below the scorecard',()=>{
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx').render(props);const trends=tree.props.children[2];assert.equal(trends.type,'TeamWeeklyTrends');assert.equal(trends.props.clients.points.length,0);assert.equal(trends.props.meetings.points.length,0);
});
test('joined-lead graph receives the team roster, full prospects, and conducted history',()=>{
 const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render(props);const trends=tree.props.children[2];
 assert.equal(h.joinedMetricCalls.length,1);assert.equal(h.joinedMetricCalls[0][0],h.clientSnapshot.members);assert.equal(h.joinedMetricCalls[0][1],records);assert.equal(h.joinedMetricCalls[0][2],h.meetingPerformance.conductedMeetings);
 assert.deepEqual(trends.props.joinedLeadStats,[]);
 assert.equal(trends.props.joinedLeadLoading,false);
 assert.equal(trends.props.onOpenJoinedLeads,props.onOpenJoinedLeads);
});
test('joined-lead graph keeps cached metrics visible while source records reload',()=>{
 const source={prospects:null,day:'2026-12-16',loading:true,error:null,reload:()=>{}};
 const h=harness('src/screens/SalesTeamLeaderDashboard.tsx',source);
 const cached=[{employeeId:10,employeeName:'SM A',activeLeadCount:20,joinedLeadCount:5}];
 h.joinedMetricCache.set('test-scope:81:2026-12-16',cached);
 const trends=h.render(props).props.children[2];
 assert.equal(trends.props.joinedLeadStats,cached);
 assert.equal(trends.props.joinedLeadLoading,false);
 assert.equal(trends.props.joinedLeadError,null);
});
test('Unloaded scorecard trends receive loading state while loaded data remains available',()=>{
 const source={prospects:null,day:'2026-12-16',loading:true,error:null,reload:()=>{}};
 const clients={records:null,members:[],loading:true,error:null,reload:()=>{}};
 const trends=harness('src/screens/SalesTeamLeaderDashboard.tsx',source,clients).render(props).props.children[2];
 assert.equal(trends.props.clientLoading,true);assert.equal(trends.props.meetingLoading,false);
});
test('Scorecard spacing is compact and the overview row is shifted down',()=>{
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx').render(props);const page=tree.props.children[0];const section=getScorecard(tree);const row=section.props.children[1];assert.equal(page.props.style[0].marginTop,0);assert.equal(page.props.style[0].paddingBottom,8);assert.equal(sectionStyle(tree).marginTop,0);assert.equal(sectionStyle(tree).padding,10);assert.equal(row.props.style[0].gap,8);
});
test('mobile overview matches SM card sizing with a full-width ranking and stacked scorecard',()=>{
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx',undefined,undefined,320).render(props);
 const page=tree.props.children[0],items=page.props.children,cards=items[1];
 const pageStyles=page.props.style.filter(Boolean);
 assert.ok(pageStyles.some(style=>style.gap===6));
 assert.equal(items[0].props.children.props.numberOfLines,1);
 assert.equal(items[0].props.style.some(style=>style?.minHeight===44),true);
 for(const card of cards){
  assert.ok(card.props.style.some(style=>style?.flexBasis==='30%'&&style.flexGrow===1&&style.minWidth===0));
  assert.ok(card.props.style.some(style=>style?.minHeight===46&&style.paddingVertical===2&&style.elevation===5));
  assert.ok(card.props.children[0].props.children[1].props.style.some(style=>style?.fontSize===8));
  assert.ok(card.props.children[0].props.children[0].props.style.some(style=>style?.position==='absolute'&&style.width===17&&style.height===18));
  assert.ok(card.props.children[1].props.style.some(style=>style?.fontSize===16));
 }
 assert.ok(items[2].props.style.some(style=>style?.width==='100%'&&style.height===46));
 assert.ok(pageStyles.some(style=>style?.paddingHorizontal===0));
 assert.ok(tree.props.children[1].props.style.some(style=>style?.marginHorizontal===0));
 assert.ok(items[0].props.children.props.style.some(style=>style?.fontSize===22&&style.lineHeight===30));
 const section=tree.props.children[1],row=section.props.children[1];
 assert.equal(row.props.style.some(style=>style?.flexDirection==='row'),false);
 assert.ok(row.props.children[0].props.style.some(style=>style?.width==='100%'));
 assert.ok(row.props.children[1].props.style.some(style=>style?.width==='100%'));
});
function sectionStyle(tree){return tree.props.children[1].props.style.find(style=>style?.marginHorizontal!==undefined)}
test('mobile prospect and meeting list pages use 2px side padding',()=>{
 for(const [file,screenProps] of [
  ['src/screens/SalesTeamProspectsScreen.tsx',{mode:'all',userId:81,onBack:()=>{},onOpenDetails:()=>{}}],
  ['src/screens/SalesTeamMeetingsScreen.tsx',{period:'today',userId:81,onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:()=>{}}],
 ]){
  const tree=harness(file,undefined,undefined,360).render(screenProps);
  assert.ok(tree.props.style.some(style=>style?.paddingHorizontal===2),file);
  const header=tree.props.children[0];
  assert.ok(header.props.style.some(style=>style?.paddingHorizontal===18&&style.borderBottomWidth===1),file);
  const panel=tree.props.children.find(child=>child?.props?.style?.some(style=>style?.borderTopWidth===0));
  assert.ok(panel,file);
  if(file.includes('SalesTeamProspectsScreen')){
   const list=find(tree,'FlatList');
   assert.ok(list.props.contentContainerStyle.some(style=>style?.paddingHorizontal===18),file);
  }
 }
});
test('Clients Made drilldown reuses frontend records without conversion endpoint calls',async()=>{
 let opened;const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');const p={kind:'clients',period:'thisWeek',onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:task=>opened=task};h.render(p);const cleanup=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));assert.equal(h.meetingCalls.length,0);assert.equal(h.clientCalls.length,0);const list=find(h.render(p),'FlatList');const card=list.props.renderItem({item:list.props.data[0],index:0}).props.children;assert.equal(card.props.assignedTo,'Current SM');assert.equal(card.props.task.lastUpdated,'15 Dec');card.props.onOpenDetails(card.props.task);assert.equal(opened.taskKind,'CLIENT');assert.equal(opened.clientCode,'CLIENT10');cleanup.forEach(fn=>fn?.());
});
