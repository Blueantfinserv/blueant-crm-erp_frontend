const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('./loadTs.cjs');
const {calendarYearTrend,hasCompleteCalendarYearTrend}=loadTs('src/screens/salesTeam/annualTrend.ts');
test('annual series has Jan-Dec in calendar order without inventing missing values',()=>{
 const data=calendarYearTrend([{month:'2026-12',count:2},{month:'2025-12',count:99},{month:'2026-11',count:0}],2026);
 assert.equal(data.points.length,12);
 assert.deepEqual(data.points.map(point=>point.label),['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']);
 assert.equal(data.points[0].count,null);assert.equal(data.points[10].count,0);assert.equal(data.points[11].count,2);
});
test('annual amounts preserve negative and exact amounts while rejecting malformed months',()=>{
 const data=calendarYearTrend([{month:'2026-01',amount:-1000.25},{month:'2026-13',amount:999},{month:'2026-02',amount:NaN},{month:'2026-12',amount:11500000}],2026,'amount');
 assert.equal(data.points[0].count,-1000.25);assert.equal(data.points[1].count,null);assert.equal(data.points[11].count,11500000);
 assert.ok(calendarYearTrend(undefined,2026).points.every(point=>point.count===null));
});
test('unique annual trends require one valid count for every month',()=>{
 const complete=Array.from({length:12},(_,index)=>({month:`2026-${String(index+1).padStart(2,'0')}`,count:index===0?0:index}));
 assert.equal(hasCompleteCalendarYearTrend(complete,2026),true);
 assert.equal(hasCompleteCalendarYearTrend(complete.slice(0,11),2026),false);
 assert.equal(hasCompleteCalendarYearTrend(undefined,2026),false);
});
function harness(width=390){
 const state=[],effects=[];let cursor=0;
 const {AnnualHoverTrend}=loadTs('src/screens/salesTeam/AnnualHoverTrend.tsx',{
  react:{useState:initial=>{const i=cursor++;if(!(i in state))state[i]=initial;return[state[i],value=>state[i]=value]},useEffect:effect=>effects.push(effect)},
  'react-native':{Text:'Text',View:'View',useWindowDimensions:()=>({width}),StyleSheet:{create:value=>value}},
  'src/modules/salesManager/dashboard/components/MeetingStatusTrendsSection.tsx':{Trend:'Trend'},
 });
 return{effects,render:(data,amount=false,unavailableMessage,options={})=>{cursor=0;return AnnualHoverTrend({title:amount?'Business Generated Trend':'Client Created Trend',icon:'calendar',color:'#123',data,amount,unavailableMessage,...options})}};
}
const chart=tree=>Array.isArray(tree.props.children)?tree.props.children.find(child=>child?.type==='Trend'):tree.props.children;

test('weekly charts retain their height and show exact week dates and values on hover or tap',()=>{
 const {calendarYearWeeks}=loadTs('src/screens/salesTeam/rmTlWeeklyTrends.ts');
 const data={growth:null,points:calendarYearWeeks(2026).map(week=>({month:week.startDate,...week,count:125}))};
 for(const width of [390,1440]){
  const h=harness(width);let trend=chart(h.render(data,true,undefined,{weekly:true,flatMissingPoints:false}));
  assert.equal(trend.props.pointUnit,'week');assert.equal(trend.props.chartHeight,width<768?100:96);
  assert.equal(trend.props.monthStartMarkersOnly,true);
  assert.equal(trend.props.headerMinHeight,32);
  assert.equal(trend.props.alignZeroBaseline,true);
  trend.props.onHoverPoint(data.points[0]);trend=chart(h.render(data,true,undefined,{weekly:true}));
  assert.equal(trend.props.flatMissingPoints,true);
  assert.equal(trend.props.tooltip.title,'Jan 1st week');assert.equal(trend.props.tooltip.dateRange,'01 Jan 2026 - 04 Jan 2026');
  assert.equal(trend.props.tooltip.value,'\u20B9125');
  trend.props.onHoverPoint(null);trend.props.onSelectPoint(data.points.at(-1));
  trend=chart(h.render(data,true,undefined,{weekly:true}));
  assert.equal(trend.props.tooltip.title,'Dec 5th week');assert.equal(trend.props.tooltip.dateRange,'28 Dec 2026 - 31 Dec 2026');
 }
});
test('weekly amount charts connect missing-value gaps visually without changing or relabeling source points',()=>{
 const {calendarYearWeeks}=loadTs('src/screens/salesTeam/rmTlWeeklyTrends.ts');
 const points=calendarYearWeeks(2026).map((week,index)=>({month:week.startDate,...week,count:index===45?125:null}));
 const data={growth:null,points};
 const h=harness(1440),trend=chart(h.render(data,true,undefined,{weekly:true}));
 assert.equal(trend.props.flatMissingPoints,true);
 assert.ok(points.every((point,index)=>index===45?point.count===125:point.count===null));
 trend.props.onHoverPoint(points[0]);
 assert.equal(chart(h.render(data,true,undefined,{weekly:true})).props.tooltip.value,'Unavailable');
});
test('weekly business trend drops missing values visually but keeps their tooltip unavailable',()=>{
 const h=harness(),points=[
  {month:'2026-12-01',startDate:'2026-12-01',endDate:'2026-12-07',label:'Dec 1st week',count:100},
  {month:'2026-12-08',startDate:'2026-12-08',endDate:'2026-12-14',label:'Dec 2nd week',count:null},
 ];
 const data={growth:null,points},options={weekly:true,dropMissingPointsToBaseline:true};
 let trend=chart(h.render(data,true,undefined,options));
 assert.equal(trend.props.dropMissingPointsToBaseline,true);
 trend.props.onHoverPoint(points[1]);
 trend=chart(h.render(data,true,undefined,options));
 assert.equal(trend.props.tooltip.value,'Unavailable');
 assert.equal(points[1].count,null);
});
test('annual charts hide static numbers and show exact values on hover or mobile tap',()=>{
 const h=harness(),data=calendarYearTrend([{month:'2026-12',amount:11500000}],2026,'amount');
 let trend=chart(h.render(data,true));assert.equal(trend.props.tooltip,null);assert.equal(trend.props.showValues,false);assert.equal(trend.props.pointUnit,'month');
 trend.props.onHoverPoint(data.points[11]);trend=chart(h.render(data,true));
 assert.equal(trend.props.tooltip.value,'\u20B91.15Cr');assert.equal(trend.props.tooltip.title,'Dec 2026');
 trend.props.onHoverPoint(null);trend=chart(h.render(data,true));assert.equal(trend.props.tooltip,null);
 trend.props.onSelectPoint(data.points[11]);assert.equal(chart(h.render(data,true)).props.tooltip.value,'\u20B91.15Cr');
});
test('amount trend tooltips abbreviate lakh and crore values without rounding rupee amounts',()=>{
 const h=harness(),data=calendarYearTrend([
  {month:'2026-01',amount:369000},
  {month:'2026-02',amount:11476000},
  {month:'2026-03',amount:36900},
 ],2026,'amount');
 let trend=chart(h.render(data,true));
 trend.props.onHoverPoint(data.points[0]);trend=chart(h.render(data,true));
 assert.equal(trend.props.tooltip.value,'\u20B93.69L');
 trend.props.onHoverPoint(data.points[1]);trend=chart(h.render(data,true));
 assert.equal(trend.props.tooltip.value,'\u20B91.15Cr');
 trend.props.onHoverPoint(data.points[2]);trend=chart(h.render(data,true));
 assert.equal(trend.props.tooltip.value,'\u20B936,900');
});
test('missing months show unavailable and chart interactions are independent',()=>{
 const data=calendarYearTrend([{month:'2026-12',count:2}],2026),one=harness(),two=harness();
 chart(one.render(data)).props.onHoverPoint(data.points[0]);
 assert.equal(chart(one.render(data)).props.tooltip.value,'Unavailable');assert.equal(chart(two.render(data)).props.tooltip,null);
 one.effects.at(-1)();assert.equal(chart(one.render(calendarYearTrend(undefined,2027))).props.tooltip,null);
});

test('missing unique-monthly data does not draw the total trend as a fallback',()=>{
 const h=harness(),message='Unique meeting trend is not available from the dashboard API yet.';
 const trend=chart(h.render(calendarYearTrend(undefined,2026),false,message));
 assert.equal(trend.props.allowMissingPoints,false);
 assert.equal(trend.props.flatMissingPoints,false);
 assert.equal(trend.props.emptyMessage,message);
});

test('annual amount trends can leave gaps for incomplete months and show a warning independently',()=>{
 const h=harness(),warning='Monthly amount data is incomplete.';
 const trend=chart(h.render(calendarYearTrend([{month:'2026-01',amount:125}],2026,'amount'),true,undefined,{flatMissingPoints:false,warningMessage:warning}));
 assert.equal(trend.props.allowMissingPoints,true);
 assert.equal(trend.props.flatMissingPoints,false);
 assert.equal(trend.props.emptyMessage,'Amounts are unavailable in the analytics response.');
 assert.equal(chart(h.render(calendarYearTrend(undefined,2026,'amount'),true,undefined,{flatMissingPoints:false,loading:true})).props.emptyMessage,'Loading trend...');
});

test('annual cards use SM-TL detailed yearly chart styling at desktop and phone widths',()=>{
 const data=calendarYearTrend([{month:'2026-12',count:2}],2026);
 for(const [width,height] of [[1400,96],[390,100]]){
  const h=harness(width),tree=h.render(data),trend=chart(tree);
  assert.equal(trend.props.showChartDetails,true);assert.equal(trend.props.animate,true);
  assert.equal(trend.props.showPointLabels,false);assert.equal(trend.props.showValues,false);
  assert.equal(trend.props.flatMissingPoints,true);assert.equal(trend.props.showYAxisValues,false);
  assert.equal(trend.props.chartHeight,height);
  assert.ok(tree.props.style.some(style=>style.borderColor==='#DCE5FF'&&style.borderRadius===17));
  assert.equal(trend.props.titleSuffix.props.children,'Jan-Dec');
  trend.props.onHoverPoint(data.points[11]);
  assert.equal(chart(h.render(data)).props.tooltip.dateRange,'01 Dec - 31 Dec, 2026');
 }
});
