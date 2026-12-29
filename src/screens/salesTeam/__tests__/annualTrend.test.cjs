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
test('annual charts hide static numbers and show exact values on hover or mobile tap',()=>{
 const h=harness(),data=calendarYearTrend([{month:'2026-12',amount:11500000}],2026,'amount');
 let trend=chart(h.render(data,true));assert.equal(trend.props.tooltip,null);assert.equal(trend.props.showValues,false);assert.equal(trend.props.pointUnit,'month');
 trend.props.onHoverPoint(data.points[11]);trend=chart(h.render(data,true));
 assert.equal(trend.props.tooltip.value,'\u20B91,15,00,000');assert.equal(trend.props.tooltip.title,'Dec 2026');
 trend.props.onHoverPoint(null);trend=chart(h.render(data,true));assert.equal(trend.props.tooltip,null);
 trend.props.onSelectPoint(data.points[11]);assert.equal(chart(h.render(data,true)).props.tooltip.value,'\u20B91,15,00,000');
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
 assert.equal(trend.props.emptyMessage,undefined);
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
  assert.ok(trend.props.titleSuffix.props.children.includes('01 Jan 2026 to 31 Dec 2026'));
  trend.props.onHoverPoint(data.points[11]);
  assert.equal(chart(h.render(data)).props.tooltip.dateRange,'01 Dec - 31 Dec, 2026');
 }
});
