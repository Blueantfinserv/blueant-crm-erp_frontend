const { withUiModules } = require('../../../../../testUtils/uiTestModules.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../MeetingStatusTrendsSection.tsx'),'utf8');
let width=1440,id=0,hoveredStatus=null,chartWidth=0;
const animationEffects=[],animationConfigs=[];
class FakeAnimatedValue{constructor(initial){this.initial=initial}setValue(){}interpolate(config){return{initial:this.initial,...config}}}
const element=(type,props)=>typeof type==='function'?type(props):({type,props});
const dependencies={react:{createElement:(type,props,...children)=>element(type,{...props,children:children.length===1?children[0]:children}),memo:component=>component,useId:()=>String(++id),useState:initial=>initial===0?[chartWidth,value=>{chartWidth=value}]:[hoveredStatus,value=>{hoveredStatus=typeof value==='function'?value(hoveredStatus):value;}],useRef:initial=>({current:initial}),useEffect:effect=>animationEffects.push(effect)},'react/jsx-runtime':{jsx:element,jsxs:element,Fragment:'Fragment'},'react-native':{Animated:{Value:FakeAnimatedValue,View:'AnimatedView',timing:(_value,config)=>{animationConfigs.push(config);return{start(){},stop(){}}}},Easing:{out:easing=>easing,cubic:'cubic'},Pressable:'Pressable',ScrollView:'ScrollView',View:'View',Text:'Text',StyleSheet:{create:styles=>styles},useWindowDimensions:()=>({width})},'react-native-paper':{Icon:'Icon'},'react-native-svg':{__esModule:true,default:'Svg',Circle:'Circle',Defs:'Defs',LinearGradient:'LinearGradient',Path:'Path',Stop:'Stop'}};
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const exported={};new Function('require','exports',output)(withUiModules(name=>{assert.ok(name in dependencies,name);return dependencies[name];}),exported);
const trend={points:[{month:'2026-08',label:"Aug '26",count:1},{month:'2026-09',label:"Sep '26",count:2},{month:'2026-10',label:"Oct '26",count:2},{month:'2026-11',label:"Nov '26",count:3}],growth:100};
const model={status:{total:4,twice:1,once:1,notMet:1,visitedNotMet:1},clients:trend,meetings:trend};
function nodes(tree){if(!tree||typeof tree!=='object')return[];if(Array.isArray(tree))return tree.flatMap(nodes);return[tree,...nodes(tree.props?.children)];}
const style=node=>{const value=typeof node.props.style==='function'?node.props.style({pressed:false}):node.props.style;return Object.assign({},...([value].flat().filter(Boolean)));};

test('web pie slices use DOM click events while native retains press events',()=>{
 try {
  for(const platform of ['web','ios']) {
   dependencies['react-native'].Platform={OS:platform};
   const slice=nodes(exported.MeetingStatusTrendsSection({data:model})).find(node=>node.props?.testID==='meeting-status-pie-slice');
   assert.equal(typeof slice.props[platform==='web'?'onClick':'onPress'],'function');
   assert.equal(slice.props[platform==='web'?'onPress':'onClick'],undefined);
  }
 } finally { delete dependencies['react-native'].Platform; }
});

test('annual weekly charts mark the first calendar day of all twelve months',()=>{
 const start=Date.UTC(2025,11,29);
 const points=Array.from({length:52},(_,index)=>({month:new Date(start+index*7*86400000).toISOString().slice(0,10),label:`Week ${index+1}`,count:index%7}));
 const all=nodes(exported.Trend({title:'Meetings',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,showChartDetails:true}));
 const markers=all.filter(node=>node.props?.testID==='trend-month-marker');
 assert.deepEqual(markers.map(node=>node.props.accessibilityLabel),Array.from({length:12},(_,index)=>`2026-${String(index+1).padStart(2,'0')}-01`));
 const firstX=parseFloat(style(markers[0]).left);
 assert.ok(Math.abs(firstX-((0.5+3/7)/52*100))<0.00001);
 assert.ok(all.filter(node=>node.props?.testID==='trend-point').every(node=>style(node).opacity===0));
});
test('month-start-only mode shows twelve monthly dots and hides individual weekly dots without changing source points',()=>{
 const start=Date.UTC(2026,0,1);
 const points=Array.from({length:53},(_,index)=>({
  month:new Date(start+index*7*86400000).toISOString().slice(0,10),
  label:`Week ${index+1}`,
  count:index%9===0?null:index,
 }));
 const originalCounts=points.map(point=>point.count);
 const all=nodes(exported.Trend({
  title:'Meetings',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,
  showChartDetails:true,allowMissingPoints:true,flatMissingPoints:false,monthStartMarkersOnly:true,
 }));
 const dots=all.filter(node=>node.props?.testID==='trend-month-marker');
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,0);
 assert.deepEqual(dots.map(node=>node.props.accessibilityLabel),Array.from({length:12},(_,index)=>`2026-${String(index+1).padStart(2,'0')}-01`));
 assert.deepEqual(points.map(point=>point.count),originalCounts);
});

test('weekly hover and selection show a cursor line and highlighted point at the active week',()=>{
 const points=Array.from({length:6},(_,index)=>({month:`2026-07-${String(index*7+1).padStart(2,'0')}`,label:`Week ${index+1}`,count:index*10}));
 const render=hoveredPointMonth=>nodes(exported.Trend({
  title:'Client Created Trend',icon:'calendar',color:'#0865F9',data:{points,growth:null},compact:false,
  showChartDetails:true,monthStartMarkersOnly:true,selectedPointMonth:points[1].month,hoveredPointMonth,
 }));
 let all=render(points[3].month);
 let cursor=all.find(node=>node.props?.testID==='trend-active-cursor');
 let marker=all.find(node=>node.props?.testID==='trend-active-point');
 assert.equal(cursor.props.d,'M 175 12 V 88');
 assert.equal(style(marker).left,`${175/3}%`);
 all=render(null);
 cursor=all.find(node=>node.props?.testID==='trend-active-cursor');
 marker=all.find(node=>node.props?.testID==='trend-active-point');
 assert.equal(cursor.props.d,'M 75 12 V 88');
 assert.equal(style(marker).left,'25%');
});

test('flat missing data gaps connect visually while source values remain null',()=>{
 const points=[
  {month:'2026-01-01',label:'Week 1',count:null},
  {month:'2026-01-05',label:'Week 2',count:100},
  {month:'2026-01-12',label:'Week 3',count:null},
  {month:'2026-01-19',label:'Week 4',count:200},
  {month:'2026-01-26',label:'Week 5',count:null},
 ];
 const all=nodes(exported.Trend({
  title:'SIP Trend',icon:'chart-line',color:'#8754F7',data:{points,growth:null},compact:false,
  showChartDetails:true,allowMissingPoints:true,flatMissingPoints:true,monthStartMarkersOnly:true,
 }));
 const lines=all.filter(node=>node.type==='Path'&&node.props.stroke==='#8754F7');
 assert.equal(lines.length,1);
 assert.ok(lines[0].props.d.includes('C'));
 assert.deepEqual(points.map(point=>point.count),[null,100,null,200,null]);
});

test('business amount trends drop unavailable weeks to zero without changing tooltip values',()=>{
 const points=[
  {month:'2026-12-01',label:'Week 1',count:100},
  {month:'2026-12-08',label:'Week 2',count:null},
  {month:'2026-12-15',label:'Week 3',count:null},
  {month:'2026-12-22',label:'Week 4',count:200},
 ];
 const all=nodes(exported.Trend({
  title:'Business Generated Trend',icon:'briefcase-outline',color:'#F97316',data:{points,growth:null},compact:false,
  showChartDetails:true,allowMissingPoints:true,flatMissingPoints:true,dropMissingPointsToBaseline:true,
  monthStartMarkersOnly:true,
 }));
 const line=all.find(node=>node.type==='Path'&&node.props.stroke==='#F97316');
 assert.ok(line.props.d.includes('C 75 50 75 88 112.5 88'));
 assert.ok(line.props.d.includes('C 150 88 150 88 187.5 88'));
 assert.deepEqual(points.map(point=>point.count),[100,null,null,200]);
});

test('short phone plots use three spaced Y-axis labels while desktop retains five',()=>{
 const props={title:'Meetings',icon:'calendar',color:'#14852A',data:trend,compact:false,showChartDetails:true,onSelectPoint(){}};
 for(const chartHeight of [56,96]){
  const all=nodes(exported.Trend({...props,chartHeight,stacked:chartHeight===56}));
  const labels=all.filter(node=>node.props?.testID==='trend-axis-label');
  assert.equal(labels.length,chartHeight===56?3:5);
  const positions=labels.map(node=>parseFloat(style(node).top)*(chartHeight-24)/100);
  for(let index=1;index<positions.length;index++)assert.ok(positions[index]-positions[index-1]>=11);
 }
});

test('trend cards can reserve a shared header height to align chart baselines',()=>{
 const all=nodes(exported.Trend({...{title:'Trend',icon:'calendar',color:'#14852A',data:trend,compact:false},headerMinHeight:32}));
 const header=all.find(node=>style(node).minHeight===32);
 assert.ok(header);
});

test('status and trends remain readable across phone, tablet, laptop and desktop structure',()=>{
 for(width of [320,360,430,768,900,1024,1199,1440]){
 const tree=exported.MeetingStatusTrendsSection({data:model}),all=nodes(tree);
 assert.equal(style(tree).flexDirection,width<1024?'column':'row');
 const trendRow=all.find(node=>node.type==='View'&&Array.isArray(node.props.style)&&node.props.style.some(value=>value&&value.gap===12&&value.flex===1));
 assert.equal(style(trendRow).flexDirection,width<768?'column':'row');
 assert.equal(all.filter(node=>node.type==='Text'&&typeof node.props.children==='string'&&node.props.children.includes('%')).length,0);
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,8);
 assert.equal(all.filter(node=>node.type==='Text'&&node.props.children==="Sep '26").length,2);
 assert.ok(all.filter(node=>node.type==='Svg'&&node.props.testID!=='meeting-status-pie').every(node=>node.props.width==='100%'));
 }
});

test('unavailable data displays dashes without drawing false zero charts and SVG IDs are unique',()=>{
 const unknown={status:{total:null,twice:null,once:null,notMet:null},clients:{...trend,points:trend.points.map(point=>({...point,count:null})),growth:null},meetings:{...trend,points:trend.points.map(point=>({...point,count:null})),growth:null}};
 const all=nodes(exported.MeetingStatusTrendsSection({data:unknown}));assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,0);
 const full=nodes(exported.MeetingStatusTrendsSection({data:model}));const ids=full.filter(node=>node.type==='LinearGradient').map(node=>node.props.id);assert.equal(new Set(ids).size,2);
});

test('trend empty messages replace unavailable data with a clear state instead of a zero line',()=>{
 const points=trend.points.map(point=>({...point,count:null}));
 const all=nodes(exported.Trend({title:'Meeting Conducted Trend',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,allowMissingPoints:false,flatMissingPoints:false,emptyMessage:'Unique meeting trend is not available yet.'}));
 assert.equal(all.some(node=>node.type==='Text'&&node.props.children==='Unique meeting trend is not available yet.'),true);
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,0);
 assert.equal(all.some(node=>node.type==='Svg'&&node.props.testID!=='meeting-status-pie'),false);
});

test('SM meeting status renders a pie chart and four buttons that open the matching lists',()=>{
 const opened=[];
 const all=nodes(exported.MeetingStatusTrendsSection({data:model,onSelectStatus:category=>opened.push(category)}));
 const buttons=all.filter(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.includes('Open list.'));
 assert.equal(buttons.length,4);
 assert.deepEqual(buttons.map(node=>node.props.accessibilityLabel),[
  'Twice + Met: 1 lead in the last 30 days. Open list.',
  'Once Met: 1 lead in the last 30 days. Open list.',
  'Visited but not met: 1 lead in the last 30 days. Open list.',
  'Not Met: 1 lead in the last 30 days. Open list.',
 ]);
 assert.ok(all.some(node=>node.props?.testID==='meeting-status-pie'));
 assert.equal(all.filter(node=>node.props?.testID==='meeting-status-pie-slice').length,4);
 assert.equal(all.some(node=>node.props?.testID==='meeting-status-total'),false);
 buttons.forEach(button=>button.props.onPress());
 assert.deepEqual(opened,['twice','once','visitedNotMet','notMet']);
});

test('RM and SC show Last 2 Months with only Once Met and Not Met at all widths',()=>{
 for(width of [320,768,1440]){
  const all=nodes(exported.MeetingStatusTrendsSection({data:model,clientStatusLayout:true}));
  const cards=all.filter(node=>node.type==='Pressable');
  assert.equal(cards.length,2);
  assert.ok(cards[0].props.accessibilityLabel.startsWith('Once Met:'));
  assert.ok(cards[1].props.accessibilityLabel.startsWith('Not Met:'));
  assert.ok(cards.every(card=>card.props.accessibilityLabel.endsWith('in the last 2 months. Open list.')));
  const heading=all.find(node=>node.type==='Text'&&node.props.accessibilityRole==='header');
  assert.ok(heading.props.children.includes('Last 2 Months'));
 }
});


test('relocated RM SC status matches the measured business height and is omitted from the trend row',()=>{
 width=1440;
 const status=nodes(exported.MeetingStatusTrendsSection({data:model,clientStatusLayout:true,statusOnly:true,statusHeight:108}));
 assert.ok(status.some(node=>node.type==='View'&&style(node).height===108));
 assert.equal(status.filter(node=>node.type==='Pressable').length,2);
 assert.equal(status.filter(node=>node.type==='Text'&&String(node.props.children).includes('Trend')).length,0);
 const trends=nodes(exported.MeetingStatusTrendsSection({data:model,clientStatusLayout:true,hideStatus:true}));
 assert.equal(trends.filter(node=>node.type==='Pressable').length,0);
 assert.equal(trends.filter(node=>node.type==='Text'&&String(node.props.children).includes('Meeting Status')).length,0);
});

test('two-month meeting trend draws two points with a valid path',()=>{
 const data={...model,meetings:{points:trend.points.slice(2),growth:null}};
 const all=nodes(exported.MeetingStatusTrendsSection({data,clientStatusLayout:true}));
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,6);
 assert.ok(all.filter(node=>node.type==='Path').every(node=>!String(node.props.d).match(/undefined|NaN/)));
});

test('business amounts reuse the same two-point shaded trend with currency formatting',()=>{
 const all=nodes(exported.Trend({title:'Business Generated Trend',icon:'briefcase-outline',color:'#2563EB',data:{points:[{month:'2026-11',label:"Nov '26",count:500},{month:'2026-12',label:"Dec '26",count:1000}],growth:null},compact:false,formatValue:value=>`₹${value}`}));
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,2);
 assert.ok(all.some(node=>node.type==='Text'&&node.props.children==='₹500'));
 assert.ok(all.some(node=>node.type==='Text'&&node.props.children==='₹1000'));
});

test('mobile trend values are smaller while desktop values keep their original size',()=>{
 const data={points:[{month:'2026-11',label:"Nov '26",count:12},{month:'2026-12',label:"Dec '26",count:34}],growth:null};
 width=360;
 let all=nodes(exported.Trend({title:'Client Created Trend',icon:'account-multiple-plus-outline',color:'#0865F9',data,compact:false,stacked:true}));
 assert.ok(all.find(node=>node.type==='Text'&&node.props.children==='12').props.style.some(value=>value?.fontSize===15));
 width=1440;
 all=nodes(exported.Trend({title:'Client Created Trend',icon:'account-multiple-plus-outline',color:'#0865F9',data,compact:false}));
 assert.ok(all.find(node=>node.type==='Text'&&node.props.children==='12').props.style.some(value=>value?.fontSize===20));
 assert.equal(all.filter(node=>node.type==='Path').length,2);
});

test('weekly trend selection uses the full chart hit area and hides persistent week values',()=>{
 width=360;chartWidth=0;
 const data={points:Array.from({length:52},(_,index)=>({month:`week-${index}`,label:`Week ${index+1}`,count:index})),growth:null};
 let selected;
 const props={
  title:'Client Created Trend',icon:'account-multiple-plus-outline',color:'#0865F9',data,compact:false,
  showPointLabels:false,showValues:false,selectedPointMonth:'week-26',
  selectedPointDetail:'Feb 3rd week · Clients: 26 · Meetings: 8',onSelectPoint:point=>{selected=point;},
 };
 let all=nodes(exported.Trend(props));
 const selector=all.find(node=>node.props?.testID==='trend-point-selector');
 assert.equal(selector.props.accessibilityRole,'adjustable');
 assert.deepEqual(selector.props.accessibilityActions.map(action=>action.name),['increment','decrement']);
 const chart=all.find(node=>node.type==='View'&&typeof node.props.onLayout==='function');
 chart.props.onLayout({nativeEvent:{layout:{width:260}}});
 all=nodes(exported.Trend(props));
 const measuredSelector=all.find(node=>node.props?.testID==='trend-point-selector');
 measuredSelector.props.onPress({nativeEvent:{locationX:132}});
 assert.equal(selected.month,'week-26');
 measuredSelector.props.onPressIn({nativeEvent:{locationX:42}});
 assert.equal(selected.month,'week-8');
 measuredSelector.props.onTouchMove({nativeEvent:{locationX:202}});
 assert.equal(selected.month,'week-40');
 measuredSelector.props.onPress({nativeEvent:{clientX:232,offsetX:999},currentTarget:{getBoundingClientRect:()=>({left:100})}});
 assert.equal(selected.month,'week-26');
 assert.ok(all.some(node=>node.type==='Text'&&node.props.children==='Feb 3rd week · Clients: 26 · Meetings: 8'));
 assert.equal(all.some(node=>node.type==='Text'&&node.props.children==='26'),false);
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,52);
 assert.ok(all.some(node=>node.props?.testID==='trend-point'&&style(node).width===13));
 width=1440;
});

test('team trends can extend the shaded chart height without changing the shared default',()=>{
 const props={title:'Client Created Trend',icon:'account-multiple-plus-outline',color:'#0865F9',data:trend,compact:false};
 const defaultChart=nodes(exported.Trend(props)).find(node=>node.props?.accessibilityLabel?.startsWith('Aug'));
 const tallerChart=nodes(exported.Trend({...props,chartHeight:84})).find(node=>node.props?.accessibilityLabel?.startsWith('Aug'));
 assert.equal(style(defaultChart).height,64);
 assert.equal(style(tallerChart).height,84);
});

test('mobile team trend scrolls week labels and shaded chart together',()=>{
 width=360;
 const all=nodes(exported.Trend({title:'Client Created Trend',icon:'account-multiple-plus-outline',color:'#0865F9',data:{points:Array.from({length:12},(_,index)=>({month:`2026-${index+1}`,label:`Week ${index+1}`,count:index})),growth:null},compact:true,stacked:true,horizontalScroll:true,animate:true}));
 const scroll=all.find(node=>node.type==='ScrollView');
 const chart=all.find(node=>node.props?.accessibilityLabel?.startsWith('Week 1:'));
 assert.equal(scroll.props.horizontal,true);
 assert.equal(scroll.props.showsHorizontalScrollIndicator,true);
 assert.equal(scroll.props.children.type,'View');
 assert.equal(scroll.props.children.props.style.width,624);
 assert.equal(style(chart).width,624);
 const reveal=all.find(node=>node.props?.testID==='trend-reveal');
 assert.deepEqual(reveal.props.style[1].width.outputRange,[0,624]);
 width=1440;
});

test('team trend lines reveal from left to right after chart measurement',()=>{
 animationEffects.length=0;animationConfigs.length=0;chartWidth=0;
 const props={title:'Client Created Trend',icon:'account-multiple-plus-outline',color:'#0865F9',data:trend,compact:false,animate:true};
 let all=nodes(exported.Trend(props));
 const chart=all.find(node=>node.type==='View'&&typeof node.props.onLayout==='function');
 chart.props.onLayout({nativeEvent:{layout:{width:360}}});
 all=nodes(exported.Trend(props));
 const reveal=all.find(node=>node.type==='AnimatedView'&&node.props.testID==='trend-reveal');
 assert.deepEqual(reveal.props.style[1].width.outputRange,[0,360]);
 animationEffects.at(-1)();
 assert.equal(animationConfigs.at(-1).duration,1100);
 assert.equal(animationConfigs.at(-1).useNativeDriver,false);
});

test('SM trends and status pie animate when their data is ready',()=>{
 animationEffects.length=0;animationConfigs.length=0;chartWidth=0;
 const render=()=>nodes(exported.MeetingStatusTrendsSection({data:model}));
 let all=render();
 assert.equal(all.filter(node=>node.props?.testID==='trend-reveal').length,2);
 assert.ok(all.some(node=>node.type==='AnimatedView'&&style(node).width===108));
 all.filter(node=>node.type==='View'&&typeof node.props.onLayout==='function').forEach(node=>node.props.onLayout({nativeEvent:{layout:{width:360}}}));
 all=render();
 animationEffects.forEach(effect=>effect());
 assert.ok(animationConfigs.some(config=>config.duration===1100&&config.useNativeDriver===false));
 assert.ok(animationConfigs.some(config=>config.duration===650&&config.useNativeDriver===true));
});

test('negative business trends keep deduction points and their zero baseline inside the chart',()=>{
 const all=nodes(exported.Trend({title:'Business Generated Trend',icon:'briefcase-outline',color:'#DC2626',data:{points:[{month:'2026-11',label:"Nov '26",count:-100},{month:'2026-12',label:"Dec '26",count:-200}],growth:null},compact:false,formatValue:value=>`-₹${Math.abs(value)}`}));
 assert.ok(all.some(node=>node.type==='Text'&&node.props.children==='-₹100'));
 assert.ok(all.some(node=>node.type==='Text'&&node.props.children==='-₹200'));
 const points=all.filter(node=>node.props?.testID==='trend-point');
 assert.equal(points.length,2);
 assert.ok(points.every(node=>parseFloat(style(node).top)>=0&&parseFloat(style(node).top)<=100));
 assert.ok(all.filter(node=>node.type==='Path').every(node=>!String(node.props.d).match(/undefined|NaN/)));
});

test('RM-TL signed trends keep zero aligned at the common chart baseline',()=>{
 const points=[100,-50,0].map((count,index)=>({month:`2026-0${index+1}-01`,label:`Week ${index+1}`,count}));
 const all=nodes(exported.Trend({
  title:'Business Generated Trend',icon:'briefcase-outline',color:'#F97316',data:{points,growth:null},
  compact:false,showChartDetails:true,alignZeroBaseline:true,
 }));
 const markers=all.filter(node=>node.props?.testID==='trend-point');
 assert.deepEqual(markers.map(marker=>style(marker).top),['12%','94%','88%']);
});

test('compact analytics keeps the SM status chart and buttons responsive at mobile and desktop widths',()=>{
 for(width of [320,430,1440]){
 const all=nodes(exported.MeetingStatusTrendsSection({data:model}));
 assert.equal(all.filter(node=>node.type==='Text'&&node.props.children==='Client Created Trend & Meeting Conducted Trend').length,0);
 for(const title of ['Client Created Trend','Meeting Conducted Trend'])assert.equal(all.filter(node=>node.type==='Text'&&node.props.children===title).length,1);
 const buttons=all.filter(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.includes('Open list.'));
 assert.equal(buttons.length,4);
 assert.ok(buttons.every(button=>style(button).minHeight===25&&style(button).borderRadius===999));
 assert.ok(buttons.every(button=>style(button).width===178));
 const pie=all.find(node=>node.props?.testID==='meeting-status-pie');
 assert.equal(pie.props.width,width<768?96:108);
 assert.equal(all.some(node=>node.props?.testID==='meeting-status-total'),false);
 const overview=all.find(node=>node.type==='View'&&style(node).minHeight===96);
 assert.equal(style(overview).flexDirection,'row');
 if(width>=1024){
  assert.equal(style(all.find(node=>node.type==='View'&&style(node).flex===30)).flex,30);
  assert.equal(style(all.find(node=>node.type==='View'&&style(node).flex===70)).flex,70);
 }else{
  assert.ok(all.filter(node=>node.type==='View'&&style(node).width==='100%').length>=2);
 }
 const charts=all.filter(node=>node.type==='View'&&node.props.accessible===true&&!node.props.accessibilityLabel?.startsWith('Meeting status pie chart'));
 assert.equal(charts.length,2);assert.ok(charts.every(node=>style(node).height===(width<768?56:64)));
 }
});

 test('RM status pie uses only Once Met and Not Met and both buttons open their lists',()=>{
 width=1440;const opened=[];
 const all=nodes(exported.MeetingStatusTrendsSection({data:{...model,status:{twice:null,once:23,notMet:114}},clientStatusLayout:true,statusOnly:true,statusHeight:112,onSelectStatus:category=>opened.push(category)}));
 assert.equal(all.filter(node=>node.props?.testID==='meeting-status-pie-slice').length,2);
 const buttons=all.filter(node=>node.type==='Pressable');buttons.forEach(button=>{assert.equal(button.props.disabled,false);button.props.onPress();});
 assert.deepEqual(opened,['once','notMet']);
 assert.equal(all.find(node=>node.props?.testID==='meeting-status-pie').props.width,64);
});
 test('RM trend row orders client, business and meeting charts',()=>{
 const business={type:'Text',props:{children:'Business Generated Trend'}};
 const all=nodes(exported.MeetingStatusTrendsSection({data:model,clientStatusLayout:true,hideStatus:true,businessTrend:business}));
 assert.deepEqual(all.filter(node=>node.type==='Text'&&String(node.props.children).endsWith('Trend')).map(node=>node.props.children),['Client Created Trend','Business Generated Trend','Meeting Conducted Trend']);
});

test('RM four-chart row places SIP between client created and net business',()=>{
 const all=nodes(exported.MeetingStatusTrendsSection({data:model,clientStatusLayout:true,hideStatus:true,
  sipTrend:{type:'Text',props:{children:'SIP Trend'}},businessTrend:{type:'Text',props:{children:'Business Generated Trend'}}}));
 assert.deepEqual(all.filter(node=>node.type==='Text'&&String(node.props.children).endsWith('Trend')).map(node=>node.props.children),['Client Created Trend','SIP Trend','Business Generated Trend','Meeting Conducted Trend']);
});


test('pie hover shows the percentage for each role layout and clears on leave',()=>{
 for(const clientStatusLayout of [false,true]){
  hoveredStatus=null;
  const render=()=>nodes(exported.MeetingStatusTrendsSection({data:model,clientStatusLayout}));
  const slice=render().find(node=>node.props?.testID==='meeting-status-pie-slice');
  slice.props.onMouseEnter();
  assert.ok(render().some(node=>node.type==='Text'&&JSON.stringify(node.props.children).includes(clientStatusLayout?'50.0':'25.0')));
  slice.props.onMouseLeave();
  assert.equal(hoveredStatus,null);
 }
});


test('annual missing-month gaps are not plotted as zero or bridged by a curve',()=>{
 hoveredStatus=null;
 const points=Array.from({length:12},(_,index)=>({month:`2026-${String(index+1).padStart(2,'0')}`,label:String(index),count:[8,9,11].includes(index)?index:null}));
 const all=nodes(exported.Trend({title:'Annual Meetings',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,allowMissingPoints:true,pointUnit:'month',showValues:false,onSelectPoint(){}}));
 const lines=all.filter(node=>node.type==='Path'&&node.props.stroke==='#14852A');
 assert.equal(lines.length,2);
 assert.ok(lines[0].props.d.includes('212.5'));assert.ok(!lines[0].props.d.includes('287.5'));
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,3);
 const control=all.find(node=>node.props?.testID==='trend-point-selector');
 assert.match(control.props.accessibilityLabel,/Select a month/);
 assert.equal(control.props.accessibilityValue.max,11);
});


test('monthly annual plots show twelve guides and markers only where backend values exist',()=>{
 hoveredStatus=null;
 const points=Array.from({length:12},(_,index)=>({month:`2026-${String(index+1).padStart(2,'0')}`,label:String(index),count:index>=10?index:null}));
 const all=nodes(exported.Trend({title:'Annual',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,showChartDetails:true,allowMissingPoints:true,showValues:false,onSelectPoint(){}}));
 assert.equal(all.filter(node=>node.type==='Path'&&node.props.stroke==='#E8EEF7').length,12);
 assert.deepEqual(all.filter(node=>node.props?.testID==='trend-month-marker').map(node=>node.props.accessibilityLabel),['2026-11-01','2026-12-01']);
});
test('individual yearly trend cards wrap independently without changing the default trend layout',()=>{
 for(width of [390,900,1440]){
  const tree=exported.MeetingStatusTrendsSection({data:model,individualTrendCards:true,clientTrend:'clients',sipTrend:'sip',businessTrend:'business',meetingTrend:'meetings'});
  assert.equal(tree.props.children.length,4);
  assert.deepEqual(tree.props.children.map(node=>node.props.children),['clients','sip','business','meetings']);
  assert.equal(tree.props.children[0].props.style.flexBasis,width<768?'100%':width<1200?'48%':'23%');
 }
});


test('flat missing months draw Jan-Dec at baseline without labels while hover retains unavailable values',()=>{
 hoveredStatus=null;
 const points=Array.from({length:12},(_,index)=>({month:`2026-${String(index+1).padStart(2,'0')}`,label:String(index),count:null}));
 let selected;
 const all=nodes(exported.Trend({title:'Annual',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,chartHeight:96,showChartDetails:true,allowMissingPoints:true,flatMissingPoints:true,showYAxisValues:false,onSelectPoint:point=>selected=point}));
 assert.equal(all.filter(node=>node.props?.testID==='trend-axis-label').length,0);
 assert.equal(all.filter(node=>node.type==='Path'&&node.props.stroke==='#DCE5F1').length,5);
 const line=all.find(node=>node.type==='Path'&&node.props.stroke==='#14852A');
 assert.ok(line.props.d.startsWith('M 6 88 L 12.5 88'));
 assert.ok(line.props.d.endsWith('L 294 88'));
 assert.equal(all.filter(node=>node.props?.testID==='trend-month-marker').length,12);
 all.find(node=>node.props?.testID==='trend-point-selector').props.onPress({nativeEvent:{locationX:0}});
 assert.equal(selected.count,null);
});
test('missing months between known months carry the last plotted level without mutating counts',()=>{
 hoveredStatus=null;
 const points=Array.from({length:12},(_,index)=>({month:`2026-${String(index+1).padStart(2,'0')}`,label:String(index),count:index===2?4:index===4?8:null}));
 const all=nodes(exported.Trend({title:'Annual',icon:'calendar',color:'#14852A',data:{points,growth:null},compact:false,showChartDetails:true,allowMissingPoints:true,flatMissingPoints:true,showYAxisValues:false}));
 const markers=all.filter(node=>node.props?.testID==='trend-point');
 assert.equal(style(markers[0]).top,'88%');
 assert.equal(style(markers[2]).top,style(markers[3]).top);
 assert.equal(style(markers[4]).top,style(markers[11]).top);
 assert.equal(points[3].count,null);assert.equal(points[11].count,null);
});
