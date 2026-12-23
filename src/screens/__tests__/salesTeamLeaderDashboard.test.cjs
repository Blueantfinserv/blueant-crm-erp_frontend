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
 const hookCalls=[],effects=[],states=[],meetingCalls=[],clientCalls=[],joinedMetricCalls=[],joinedMetricCache=new Map();let cursor=0;const node=(type,props)=>({type,props});
 const meetingPerformance={meetingCounts:Array(10).fill(1),outsideMeetingCounts:Array(10).fill(0),totalMeetingCount:4,conductedMeetings:[{meetingCode:'TEAM-M1',meetingDate:'2026-11-15'}],meetingsByCount:Array.from({length:10},()=>[]),loading:false,error:null,retry:()=>{}};
 const deps={react:{useState:initial=>{const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useEffect:effect=>effects.push(effect),useMemo:fn=>fn()},'react/jsx-runtime':{jsx:node,jsxs:node},'react-native':Object.assign(Object.fromEntries(['View','Text','Pressable','TextInput','FlatList','ActivityIndicator'].map(x=>[x,x])),{StyleSheet:{create:x=>x},useWindowDimensions:()=>({width})}),'react-native-paper':{Icon:'Icon'},
 'src/components/CustomDateRangeFilter.tsx': { CustomDateRangeFilter: 'CustomDateRangeFilter' },
 'src/screens/salesTeam/useRmTeamTotals.ts':{useRmTeamTotals:(userId,members,selectedId)=>({clients:{value:selectedId===87?4:15,error:null},prospects:{value:selectedId===87?6:24,error:null},retry:()=>{}})},
 'src/screens/salesTeam/useMappedRmTeam.ts':{useMappedRmTeam:()=>({members:[{employeeId:86,employeeName:'Mapped RM',roleCode:'RELATIONSHIP_MANAGER'},{employeeId:87,employeeName:'Mapped SC',roleCode:'SALES_COORDINATOR'}],loading:false,error:null,reload:async()=>{}})},
 'src/screens/salesTeam/useTeamCreatedClients.ts':{useTeamCreatedClients:()=>{hookCalls.push('clients');return clientSnapshot}},
 'src/screens/salesTeam/useTeamProspects.ts':{useTeamProspects:()=>{hookCalls.push('prospects');return source}},
 'src/screens/salesTeam/useTeamMeetingPerformance.ts':{useTeamMeetingPerformance:()=>{hookCalls.push('meetings');return meetingPerformance}},
 'src/screens/salesTeam/teamTrendSelectors.ts':{buildTeamWeeklyTrends:()=>({clients:{points:[],growth:null},meetings:{points:[],growth:null}}),buildTeamMeetingPeriodCounts:()=>({today:{value:1,error:false},thisWeek:{value:1,error:false},last4Weeks:{value:1,error:false}})},
 'src/screens/salesTeam/teamJoinedLeadSelectors.ts':{buildTeamJoinedLeadMetrics:(...args)=>{joinedMetricCalls.push(args);return[]},cacheTeamJoinedLeadMetrics:(identity,metrics)=>joinedMetricCache.set(identity,metrics),getCachedTeamJoinedLeadMetrics:identity=>joinedMetricCache.get(identity)??null},
 'src/screens/salesTeam/teamProspectStore.ts':{teamProspectScope:userId=>`test-scope:${userId}`},
 'src/screens/salesTeam/TeamWeeklyTrends.tsx':{TeamWeeklyTrends:'TeamWeeklyTrends'},
 'src/screens/salesTeam/TeamMeetingsCard.tsx':{TeamMeetingsCard:'TeamMeetingsCard'},
 'src/screens/salesTeam/TeamProspectMeetingCount.tsx':{TeamProspectMeetingCount:'TeamProspectMeetingCount'},
 'src/components/FilterActiveOutline.tsx':{FilterActiveOutline:'FilterActiveOutline'},
 'src/components/LoadingSkeleton.tsx':{LoadingSkeleton:'LoadingSkeleton',SkeletonBlock:'SkeletonBlock'},
 'src/screens/salesTeam/taskSelectors.ts':{...selectors,teamTaskBuckets:rows=>selectors.teamTaskBuckets(rows,now),teamCalendarDate:()=> '2026-12-16'},
 'src/components/SearchField.tsx':{SearchField:'SearchField'},'src/components/ui/SearchField.tsx':{SearchField:'SearchField'},'src/components/SalesManagerFilter.tsx':{SalesManagerFilter:'SalesManagerFilter'},
 'src/modules/salesManager/dashboard/components/TodayOverviewCard.tsx':{RankBlock:'RankBlock'},
 'src/modules/salesManager/tasks/components/SalesTaskCard.tsx':{SalesTaskCard:'SalesTaskCard'},
 'src/api/meeting.ts':{meetingApi:{getTeamConversions:async(...args)=>{clientCalls.push(args);return{data:{content:[{leadId:10,clientCode:'CLIENT10',clientName:'Converted Client',convertedAt:'2026-12-15T12:00:00',convertedEmployeeName:'Original SM',assignedEmployeeName:'Current SM',leadStatus:'CONVERTED',lastRemarks:'Converted successfully'}],totalElements:1,totalPages:1}}},getTeamConductedMeetings:async(...args)=>{meetingCalls.push(args);return{data:{content:[{leadId:9,meetingCode:'MC9',clientName:'Conducted Lead',meetingDate:'2026-12-15',nextMeetingDate:'2026-12-20',assignedEmployeeName:'SM A',meetingRemarks:'Portfolio review',meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'}],totalElements:1,totalPages:1}}},getTeamThisWeekProspects:()=>{throw new Error('Weekly backend bucket must not be called')},getSalesTeamMembers:async()=>({data:[{employeeId:10,employeeName:'SM A',roleCode:'SALES_MANAGER'},{employeeId:20,employeeName:'SM B',roleCode:'SALES_MANAGER'}]})}},
 'src/modules/salesManager/dashboard/greeting.ts':{dashboardGreeting:()=> 'Good Evening',nextGreetingDelay:()=>1000},'src/theme/theme.ts':{theme:{colors:{text:'#123'},spacing:{sm:8,xs:4},radius:{lg:20},shadow:{card:{}}}}};
 const output=loadTs(file,deps);
 return {hookCalls,effects,states,meetingCalls,clientCalls,joinedMetricCalls,joinedMetricCache,meetingPerformance,clientSnapshot,render:props=>{cursor=0;let tree=Object.values(output)[0](props);while(typeof tree?.type==='function')tree=tree.type(tree.props);return tree}};
}
const props={user:{id:701,fullName:'Test Team Leader'},onOpenProspects:()=>{},onOpenTask:()=>{},onOpenMeetingCount:()=>{},onOpenJoinedLeads:()=>{}};
function find(node,type){if(!node||typeof node!=='object')return null;if(node.type===type)return node;for(const child of [node.props?.children].flat(Infinity)){const result=find(child,type);if(result)return result}return null}
function textContent(node){if(Array.isArray(node))return node.map(textContent).join(' ');if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return '';return textContent(node.props?.children)}
function displayedCount(card){return textContent(card.props.children[1]).split(' / ')[0].trim()}
function getOverviewCards(tree){const top=tree.props.children[0].props.children[1];const tasks=tree.props.children[2].props.taskCard.props.children[1];return [top[0],...tasks,top[4]]}
function getScorecard(tree){return tree.props.children[1]}
function getTeamMetricCards(tree){return getScorecard(tree).props.children[1].props.children[0].props.children}
test('Dashboard cards derive Today, Pending and Overdue from the same complete team list',()=>{
 let opened;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render({...props,onOpenTask:mode=>opened=mode});const cards=getOverviewCards(tree);
 assert.equal(cards.length,5);assert.deepEqual(cards.slice(0,4).map(card=>displayedCount(card)),['4','1','1','1']);
 for(const [index,mode] of [[1,'today'],[2,'pending'],[3,'overdue']]){cards[index].props.onPress();assert.equal(opened,mode)}
});
test('No partial counts: initial fetch shows loading and errors offer retry',()=>{
 let retries=0;const source={prospects:null,day:'2026-12-16',loading:true,error:null,reload:()=>retries++};const h=harness('src/screens/SalesTeamLeaderDashboard.tsx',source);
 let cards=getOverviewCards(h.render(props));assert.ok(cards.slice(0,4).every(card=>card.props.children[1].type==='LoadingSkeleton'));
 source.loading=false;source.error='Could not load all pages';cards=getOverviewCards(h.render(props));assert.ok(cards.slice(0,4).every(card=>displayedCount(card)==='Retry'));cards[0].props.onPress();assert.equal(retries,1);
});
test('Empty complete list shows zero; background refresh preserves existing values',()=>{
 for(const [prospects,expected] of [[[],['0','0','0','0']],[records,['4','1','1','1']]]){
  const h=harness('src/screens/SalesTeamLeaderDashboard.tsx',{prospects,day:'2026-12-16',loading:true,error:null,reload:()=>{}});const cards=getOverviewCards(h.render(props));assert.deepEqual(cards.slice(0,4).map(card=>displayedCount(card)),expected);
 }
});
test('Each card opens a matching local list and Details reuses the selected meeting identity',()=>{
 for(const mode of ['all','today','pending','overdue']){
  let opened;const h=harness('src/screens/SalesTeamProspectsScreen.tsx');const tree=h.render({mode,userId:701,onBack:()=>{},onOpenDetails:task=>opened=task});const list=find(tree,'FlatList');assert.equal(list.props.numColumns,3);assert.equal(list.props.data.length,mode==='all'?4:1);
  const item=list.props.data[0];const row=list.props.renderItem({item,index:0});const card=row.props.children;assert.equal(card.type,'SalesTaskCard');assert.equal(card.props.actionMode,'details');assert.equal(card.props.assignedTo,item.assignedEmployeeName);assert.equal(card.props.width,'100%');assert.equal(card.props.onUpdateMeeting,undefined);card.props.onOpenDetails(card.props.task);assert.equal(opened.leadId,item.leadId);if(mode==='pending'){assert.equal(opened.id,'M2');assert.equal(opened.meetingCode,'M2');assert.equal(opened.taskKind,'MEETING')}
 }
});
test('Search and SM filter apply to the loaded bucket without fetching more list pages',()=>{
 const h=harness('src/screens/SalesTeamProspectsScreen.tsx');const p={mode:'all',userId:701,onBack:()=>{},onOpenDetails:()=>{}};h.render(p);h.states[1]='lead';h.states[2]='20';const list=find(h.render(p),'FlatList');assert.deepEqual(list.props.data.map(item=>item.leadId),[2,4]);h.states[1]='future';assert.deepEqual(find(h.render(p),'FlatList').props.data.map(item=>item.leadId),[4]);
});

test('This Week Task card opens its own list with a count independent of next follow-up',()=>{
 let opened;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const cards=getOverviewCards(h.render({...props,onOpenTask:mode=>opened=mode}));assert.equal(cards[4].props.children[0].props.children[1].props.children,'This Week Task');assert.equal(displayedCount(cards[4]),'4');cards[4].props.onPress();assert.equal(opened,'week');
});
test('This Week card and list share frontend last-updated/conducted selection without weekly API calls',()=>{
 const source={prospects:[
  {leadId:1,clientName:'Exclude',lastUpdatedDate:'2026-12-07',completedMeetingsCount:1},
  {leadId:2,clientName:'Future plan',lastUpdatedDate:'2026-12-05',completedMeetingsCount:2,nextFollowupDate:'2099-01-01'},
  {leadId:3,clientName:'Never met',lastUpdatedDate:'2026-12-12',completedMeetingsCount:0},
 ],day:'2026-12-16',loading:false,error:null,reload:()=>{}};
 const dashboard=harness('src/screens/SalesTeamLeaderDashboard.tsx',source);assert.equal(displayedCount(getOverviewCards(dashboard.render(props))[4]),'2');
 const h=harness('src/screens/SalesTeamProspectsScreen.tsx',source);const list=find(h.render({mode:'week',userId:701,onBack:()=>{},onOpenDetails:()=>{}}),'FlatList');assert.deepEqual(list.props.data.map(item=>item.leadId),[2,3]);
});

test('Today requests pending and verified meetings and shows the matching PC verification badge',async()=>{
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');
 const p={period:'today',onBack(){},onOpenDetails(){}};
 h.render(p);const cleanup=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(h.meetingCalls[0][0].verificationStatuses,['PENDING','VERIFIED']);
 const list=find(h.render(p),'FlatList');
 for(const [status,label] of [['PENDING','Not Verified'],['VERIFIED','Verified']]){
  const card=list.props.renderItem({item:{kind:'meetings',record:{meetingCode:'M1',meetingDate:'2026-12-16',verificationStatus:status}},index:0}).props.children;
  assert.equal(card.props.verificationBadge,label);
 }
 cleanup.forEach(fn=>fn?.());
});

test('Yesterday requests only PC-verified meetings for the previous calendar day',async()=>{
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');
 const p={period:'yesterday',onBack(){},onOpenDetails(){}};
 h.render(p);const cleanup=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(h.meetingCalls[0][0],{fromDate:'2026-12-15',toDate:'2026-12-15',verificationStatuses:['VERIFIED']});
 cleanup.forEach(fn=>fn?.());
});

test('Number of Meetings card sits below the overview and opens the selected conducted period',()=>{
 let selected;const h=harness('src/screens/SalesTeamLeaderDashboard.tsx');const tree=h.render({...props,onOpenMeetings:period=>selected=period});const meetingCard=getTeamMetricCards(tree)[0];assert.equal(meetingCard.type,'TeamMeetingsCard');assert.equal(meetingCard.props.userId,701);assert.equal(meetingCard.props.day,'2026-12-16');meetingCard.props.onOpen('last4Weeks');assert.equal(selected,'last4Weeks');
});

test('Conducted meeting drilldown loads one selected page and reuses Details with correct dates/remarks',async()=>{
 let opened;const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');const p={period:'last4Weeks',onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:task=>opened=task};h.render(p);const cleanups=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.meetingCalls.length,1);assert.deepEqual(h.meetingCalls[0].slice(0,3),[{fromDate:'2026-11-19',toDate:'2026-12-16',verificationStatuses:['VERIFIED']},0,50]);const list=find(h.render(p),'FlatList');assert.equal(list.props.data.length,1);const card=list.props.renderItem({item:list.props.data[0],index:0}).props.children;assert.equal(card.type,'SalesTaskCard');assert.equal(card.props.task.remarks,'Portfolio review');assert.equal(card.props.task.lastUpdated,'15 Dec');assert.equal(card.props.task.nextFollowUpDate,'20 Dec');card.props.onOpenDetails(card.props.task);assert.equal(opened.meetingCode,'MC9');cleanups.forEach(fn=>fn?.());assert.equal(h.meetingCalls[0][3].aborted,true);
});
test('Meetings and clients headers replace period badges with search and manager filter',()=>{
 for(const kind of ['meetings','clients']){
  const tree=harness('src/screens/SalesTeamMeetingsScreen.tsx').render({kind,period:'last4Weeks',onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:()=>{}});
  const header=tree.props.children[0],content=textContent(header);
  assert.ok(find(header,'SearchField'));
  assert.ok(find(header,'SalesManagerFilter'));
  assert.doesNotMatch(content,/Today|This Week|Last 4 Weeks/);
 }
});
test('team-wide meeting list does not send the team leader ID as an SM filter',async()=>{
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');const p={period:'last4Weeks',userId:701,onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:()=>{}};
 h.render(p);const cleanups=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.meetingCalls.length,1);assert.ok(!Object.hasOwn(h.meetingCalls[0][0],'smEmployeeId'));assert.ok(!Object.hasOwn(h.meetingCalls[0][0],'smTlEmployeeId'));
 cleanups.forEach(fn=>fn?.());
});
test('selecting a listed Sales Manager sends only that member-performance employeeId',async()=>{
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');const p={period:'last4Weeks',userId:702,onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:()=>{}};
 h.render(p);h.states[3]='10';h.states[4]=[{employeeId:10,roleCode:'SALES_MANAGER'}];h.render(p);
 const cleanup=h.effects[h.effects.length-1]();await new Promise(resolve=>setImmediate(resolve));
 const body=h.meetingCalls[0][0];
 assert.equal(body.smEmployeeId,10);assert.ok(!Object.hasOwn(body,'smTlEmployeeId'));assert.notEqual(body.smEmployeeId,p.userId);
 cleanup?.();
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
 h.joinedMetricCache.set('test-scope:701:2026-12-16',cached);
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
 const page=tree.props.children[0],items=page.props.children,cards=getOverviewCards(tree);
 const pageStyles=page.props.style.filter(Boolean);
 assert.ok(pageStyles.some(style=>style.gap===6));
 assert.equal(items[0].props.children[0].props.numberOfLines,1);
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
 assert.ok(items[0].props.children[0].props.style.some(style=>style?.fontSize===18&&style.lineHeight===26));
 const section=tree.props.children[1],row=section.props.children[1];
 assert.equal(row.props.style.some(style=>style?.flexDirection==='row'),false);
 assert.ok(row.props.children[0].props.style.some(style=>style?.width==='100%'));
 assert.ok(row.props.children[1].props.style.some(style=>style?.width==='100%'));
});
function sectionStyle(tree){return tree.props.children[1].props.style.find(style=>style?.marginHorizontal!==undefined)}
test('mobile prospect and meeting list pages use 2px side padding',()=>{
 for(const [file,screenProps] of [
  ['src/screens/SalesTeamProspectsScreen.tsx',{mode:'all',userId:701,onBack:()=>{},onOpenDetails:()=>{}}],
  ['src/screens/SalesTeamMeetingsScreen.tsx',{period:'today',userId:701,onPeriodChange:()=>{},onBack:()=>{},onOpenDetails:()=>{}}],
 ]){
  const tree=harness(file,undefined,undefined,360).render(screenProps);
  assert.ok(tree.props.style.some(style=>style?.paddingHorizontal===2),file);
  const header=tree.props.children[0];
  assert.ok(header.props.style.some(style=>style?.paddingHorizontal===(file.includes('SalesTeamMeetingsScreen')?10:18)&&style.borderBottomWidth===1),file);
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

test('task cards move from the header into the third-row panel without duplicating actions',()=>{
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx').render(props);
 const top=tree.props.children[0].props.children[1];
 assert.equal(top.length,5);
 assert.deepEqual([top[0],top[4]].map(card=>card.props.children[0].props.children[1].props.children),['Total Prospect','This Week Task']);
 assert.equal(top[1].type,'Pressable');
 const tasks=tree.props.children[2].props.taskCard.props.children[1];
 assert.deepEqual(tasks.map(card=>card.props.children[0].props.children[1].props.children),["Today's Task",'Pending Task','Overdue Task']);
 const greeting=tree.props.children[0].props.children[0].props.children[0];
 assert.ok(greeting.props.style.some(style=>style?.fontSize===15&&style.lineHeight===22));
});

test('each task card renders per-SM names and its matching bucket count',()=>{
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx').render(props);
 const tasks=tree.props.children[2].props.taskCard.props.children[1];
 for(const [index,expected] of [[0,'1'],[1,'0'],[2,'1']]){
   const rows=tasks[index].props.children[2].props.children;
   assert.equal(rows.length,1);
   assert.equal(rows[0].props.children[0].props.children,'Current SM');
   assert.equal(rows[0].props.children[1].props.children,expected);
 }
});

test('each capsule opens the correct task category and Sales Manager without triggering the parent',()=>{
 let opened;let stopped=0;
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx').render({...props,onOpenTask:(mode,employeeId)=>opened={mode,employeeId}});
 const cards=tree.props.children[2].props.taskCard.props.children[1];
 for(const [index,mode] of [[0,'today'],[1,'pending'],[2,'overdue']]){
  const capsule=cards[index].props.children[2].props.children[0];
  assert.equal(capsule.type,'Pressable');
  capsule.props.onPress({stopPropagation:()=>stopped++});
  assert.deepEqual(opened,{mode,employeeId:10});
 }
 assert.equal(stopped,3);
});

test('capsule drilldown initializes the SM filter for each task category',()=>{
 for(const [mode,expected] of [['today',[1]],['pending',[]],['overdue',[3]]]){
  const tree=harness('src/screens/SalesTeamProspectsScreen.tsx').render({mode,userId:81,initialSmEmployeeId:10,onBack:()=>{},onOpenDetails:()=>{}});
  assert.deepEqual(find(tree,'FlatList').props.data.map(item=>item.leadId),expected);
 }
});

test('Met Last Week card and list show the exact prospects excluded from This Week',()=>{
 const prospects=[
  {leadId:1,clientName:'Met Monday',lastUpdatedDate:'2026-12-07',completedMeetingsCount:1},
  {leadId:2,clientName:'Met Sunday',lastUpdatedDate:'2026-12-13',meetingConducted:'CONDUCTED'},
  {leadId:3,clientName:'Not met',lastUpdatedDate:'2026-12-05',completedMeetingsCount:1},
 ];
 const source={prospects,day:'2026-12-16',loading:false,error:null,reload:()=>{}};
 let opened;
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx',source).render({...props,onOpenTask:mode=>opened=mode});
 const card=tree.props.children[0].props.children[1][1];
 assert.equal(displayedCount(card),'2');card.props.onPress();assert.equal(opened,'metLastWeek');
 const screen=harness('src/screens/SalesTeamProspectsScreen.tsx',source).render({mode:'metLastWeek',userId:81,onBack:()=>{},onOpenDetails:()=>{}});
 assert.deepEqual(find(screen,'FlatList').props.data.map(item=>item.leadId),[1,2]);
});

test('Not Met cards and drilldowns share counts and open the corresponding complete-week list',()=>{
 let opened;
 const tree=harness('src/screens/SalesTeamLeaderDashboard.tsx').render({...props,onOpenTask:mode=>opened=mode});
 for(const [index,mode] of [[2,'notMet2'],[3,'notMet4']]){
  const card=tree.props.children[0].props.children[1][index];
  card.props.onPress();assert.equal(opened,mode);
  const listTree=harness('src/screens/SalesTeamProspectsScreen.tsx').render({mode,userId:81,onBack:()=>{},onOpenDetails:()=>{}});
  assert.equal(displayedCount(card),String(find(listTree,'FlatList').props.data.length));
 }
});

test('mobile meetings and clients constrain search controls without growing the header',()=>{
 for(const kind of ['meetings','clients']) for(const width of [320,390]){
  const tree=harness('src/screens/SalesTeamMeetingsScreen.tsx',undefined,undefined,width).render({kind,period:'today',userId:701,onBack:()=>{},onPeriodChange:()=>{},onOpenDetails:()=>{}});
  assert.ok(tree.props.style.some(style=>style?.minWidth===0&&style.width==='100%'));
  const filters=tree.props.children[0].props.children[1];
  assert.ok(filters.props.style.some(style=>style?.flexDirection==='column'&&style.minWidth===0));
  const search=filters.props.children[0];
  assert.ok(search.props.style.some(style=>style?.flexGrow===0&&style.height===38&&style.minWidth===0));
  assert.ok(filters.props.children[1].props.style.some(style=>style?.width==='100%'&&style.minWidth===0));
 }
});

test('universal dropdown filters dashboard metrics and drilldowns while keeping team panels unchanged',()=>{
 const clients={records:[
  {leadId:10,assignedSalesPersonId:10,clientCreatedDate:'2026-12-16',leadStatus:'CONVERTED'},
  {leadId:20,assignedSalesPersonId:20,clientCreatedDate:'2026-12-16',leadStatus:'CONVERTED'},
 ],members:[{employeeId:10,employeeCode:'A',employeeName:'SM A',roleCode:'SALES_MANAGER'},{employeeId:20,employeeCode:'B',employeeName:'SM B',roleCode:'SALES_MANAGER'}],error:null,loading:false,reload:()=>{}};
 const h=harness('src/screens/SalesTeamLeaderDashboard.tsx',undefined,clients);
 h.meetingPerformance.conductedMeetings=[
  {leadId:1,meetingCode:'A1',assignedEmployeeId:10,employeeCode:'A',meetingDate:'2026-12-16',meetingNumber:1,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
  {leadId:2,meetingCode:'B1',assignedEmployeeId:20,employeeCode:'B',meetingDate:'2026-12-16',meetingNumber:1,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
 ];
 let opened,selection;
 const p={...props,onSelectEmployee:id=>selection=id,onOpenProspects:id=>opened=id,onOpenTask:(mode,id)=>opened={mode,id},onOpenMeetings:(period,id)=>opened={period,id},onOpenClients:(period,id)=>opened={period,id},onOpenMeetingCount:(number,id)=>opened={number,id}};
 let tree=h.render(p);
 find(tree,'SalesManagerFilter').props.onChange('10');
 tree=h.render(p);
 assert.equal(selection,10);
 assert.ok(tree.props.children[0].props.children[1].every(card=>find(card,'FilterActiveOutline')));
 const top=tree.props.children[0].props.children[1];
 assert.equal(displayedCount(top[0]),'2');assert.match(textContent(top[0].props.children[1]),/80/);
 top[0].props.onPress();assert.equal(opened,10);
 top[4].props.onPress();assert.deepEqual(opened,{mode:'week',id:10});
 const metrics=getTeamMetricCards(tree);metrics[0].props.onOpen('today');assert.deepEqual(opened,{period:'today',id:10});
 metrics[1].props.onOpen('thisWeek');assert.deepEqual(opened,{period:'thisWeek',id:10});
 assert.equal(metrics[1].props.meetingCounts.today.value,1);
 assert.ok(metrics.every(card=>card.props.filterActive));
 assert.deepEqual(metrics[0].props.targets,{yesterday:8,today:8,thisWeek:40,last4Weeks:160});
 const graph=getScorecard(tree).props.children[1].props.children[1].props.children;
 assert.equal(graph.props.performance.totalMeetingCount,1);
 assert.equal(graph.props.filterActive,true);
 assert.equal(tree.props.children[2].props.filterActive,true);
 assert.deepEqual(graph.props.prospects.map(x=>x.leadId),[1,3]);
 graph.props.onOpenMeetingCount(1);assert.deepEqual(opened,{number:1,id:10});
 const tasks=tree.props.children[2].props.taskCard.props.children[1];
 assert.equal(displayedCount(tasks[1]),'1');
 assert.ok(tasks.every(card=>!find(card,'FilterActiveOutline'))); // Pending remains team-wide, owned by SM B.
 assert.equal(h.joinedMetricCalls.at(-1)[0].length,2);
 find(tree,'SalesManagerFilter').props.onChange('');tree=h.render(p);
 assert.equal(displayedCount(tree.props.children[0].props.children[1][0]),'4');
 assert.match(textContent(tree.props.children[0].props.children[1][0].props.children[1]),/160/);
 assert.deepEqual(getTeamMetricCards(tree)[0].props.targets,{yesterday:16,today:16,thisWeek:80,last4Weeks:320});
 assert.ok(tree.props.children[0].props.children[1].every(card=>!find(card,'FilterActiveOutline')));
 assert.ok(getTeamMetricCards(tree).every(card=>!card.props.filterActive));
 assert.equal(tree.props.children[2].props.filterActive,false);
});

test('selected meeting drilldown waits for roster and never requests all managers first',async()=>{
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx');
 const p={kind:'meetings',period:'today',initialSmEmployeeId:10,userId:701,onBack:()=>{},onPeriodChange:()=>{},onOpenDetails:()=>{}};
 h.render(p);const count=h.effects.length;const cleanups=h.effects.slice().map(fn=>fn());
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.meetingCalls.length,0);
 h.render(p);h.effects.slice(count).forEach(fn=>cleanups.push(fn()));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.meetingCalls.length,1);assert.equal(h.meetingCalls[0][0].smEmployeeId,10);
 cleanups.forEach(fn=>fn?.());
});


test('Total Prospects custom range uses last meeting date, includes both boundaries, and clears without losing missing-date leads',()=>{
 const source={prospects:[
  {leadId:1,lastMeetingDate:'2026-12-01',assignmentDate:'2026-11-01'},
  {leadId:2,lastMeetingDate:'2026-12-05T10:00:00',assignmentDate:'2026-11-02'},
  {leadId:3,lastMeetingDate:'2026-12-06',assignmentDate:'2026-12-02'},
  {leadId:4,assignmentDate:'2026-12-02'},
 ],day:'2026-12-16',loading:false,error:null,reload:()=>{}};
 const h=harness('src/screens/SalesTeamProspectsScreen.tsx',source),p={mode:'all',onBack(){},onOpenDetails(){}};
 find(h.render(p),'CustomDateRangeFilter').props.onChange({from:'2026-12-01',to:'2026-12-05'});
 assert.deepEqual(find(h.render(p),'FlatList').props.data.map(row=>row.leadId),[1,2]);
 find(h.render(p),'CustomDateRangeFilter').props.onChange(null);
 assert.equal(find(h.render(p),'FlatList').props.data.length,4);
});

test('client list custom range overrides the dashboard period and preserves manager/search filters',()=>{
 const clients={records:[
  {leadId:1,clientName:'Old',clientCreatedDate:'2026-11-02',assignedSalesPersonId:10},
  {leadId:2,clientName:'Today',clientCreatedDate:'2026-12-16',assignedSalesPersonId:10},
 ],members:[],loading:false,error:null,reload(){}};
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx',undefined,clients),p={kind:'clients',period:'today',onBack(){},onOpenDetails(){}};
 assert.equal(find(h.render(p),'FlatList').props.data[0].record.leadId,2);
 find(h.render(p),'CustomDateRangeFilter').props.onChange({from:'2026-11-01',to:'2026-11-30'});
 assert.deepEqual(find(h.render(p),'FlatList').props.data.map(row=>row.record.leadId),[1]);
 find(h.render(p),'CustomDateRangeFilter').props.onChange(null);
 assert.equal(find(h.render(p),'FlatList').props.data[0].record.leadId,2);
});

test('conducted meeting custom range is sent to the server rather than filtering only a fetched page',async()=>{
 const h=harness('src/screens/SalesTeamMeetingsScreen.tsx'),p={kind:'meetings',period:'today',onBack(){},onOpenDetails(){}};
 find(h.render(p),'CustomDateRangeFilter').props.onChange({from:'2026-11-01',to:'2026-11-30'});
 h.render(p);const cleanups=h.effects.map(fn=>fn());await new Promise(resolve=>setImmediate(resolve));
 assert.ok(h.meetingCalls.some(([filter])=>filter.fromDate==='2026-11-01'&&filter.toDate==='2026-11-30'));
 cleanups.forEach(fn=>fn?.());
});


test('RM-TL UI preview reuses the dashboard without mounting SM-TL data hooks or opening drilldowns', () => {
  let opened = false;
  const h = harness('src/screens/SalesTeamLeaderDashboard.tsx');
  const tree = h.render({ ...props, uiOnly: true, onOpenProspects: () => { opened = true; } });
  assert.deepEqual(h.hookCalls, []);
  const filter=find(tree,'SalesManagerFilter');
  assert.deepEqual(filter.props.members.map(member=>member.employeeName),['Mapped RM','Mapped SC']);
  assert.equal(filter.props.memberLabel,'RM / SC');
  filter.props.onChange('87');
  const selectedTree=h.render({...props,uiOnly:true});
  assert.equal(find(selectedTree,'SalesManagerFilter').props.value,'87');
  const selectedTop=selectedTree.props.children[0].props.children[1];
  assert.equal(displayedCount(selectedTop[0]),'4');
  assert.equal(displayedCount(selectedTop[1]),'6');
  const cards = getOverviewCards(tree);
  assert.equal(displayedCount(cards[0]), '15');
  const top=tree.props.children[0].props.children[1];
  assert.equal(textContent(top[0].props.children[0]).trim(),'Total Clients');
  assert.equal(textContent(top[1].props.children[0]).trim(),'Total Prospect');
  assert.equal(displayedCount(top[1]),'24');
  assert.equal(top.length,6);
  cards[0].props.onPress();
  assert.equal(opened, false);
  assert.ok(getTeamMetricCards(tree).every(card => card.type === 'TeamMeetingsCard'));
  assert.equal(tree.props.children[2].type, 'TeamWeeklyTrends');
});
