const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../MeetingStatusTrendsSection.tsx'),'utf8');
let width=1440,id=0;
const element=(type,props)=>typeof type==='function'?type(props):({type,props});
const dependencies={react:{memo:component=>component,useId:()=>String(++id)},'react/jsx-runtime':{jsx:element,jsxs:element,Fragment:'Fragment'},'react-native':{Pressable:'Pressable',View:'View',Text:'Text',StyleSheet:{create:styles=>styles},useWindowDimensions:()=>({width})},'react-native-paper':{Icon:'Icon'},'react-native-svg':{__esModule:true,default:'Svg',Circle:'Circle',Defs:'Defs',LinearGradient:'LinearGradient',Path:'Path',Stop:'Stop'}};
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const exported={};new Function('require','exports',output)(name=>{assert.ok(name in dependencies,name);return dependencies[name];},exported);
const trend={points:[{month:'2026-09',label:"Sep '26",count:1},{month:'2026-10',label:"Oct '26",count:2},{month:'2026-11',label:"Nov '26",count:3}],growth:100};
const model={status:{total:4,twice:1,once:1,notMet:1},clients:trend,meetings:trend};
function nodes(tree){if(!tree||typeof tree!=='object')return[];if(Array.isArray(tree))return tree.flatMap(nodes);return[tree,...nodes(tree.props?.children)];}
const style=node=>{const value=typeof node.props.style==='function'?node.props.style({pressed:false}):node.props.style;return Object.assign({},...([value].flat().filter(Boolean)));};

test('status and trends remain readable across phone, tablet, laptop and desktop structure',()=>{
 for(width of [320,360,430,768,900,1024,1199,1440]){
 const tree=exported.MeetingStatusTrendsSection({data:model}),all=nodes(tree);
 assert.equal(style(tree).flexDirection,width<1024?'column':'row');
 const trendRow=all.find(node=>node.type==='View'&&Array.isArray(node.props.style)&&node.props.style.some(value=>value&&value.gap===12&&value.flex===1));
 assert.equal(style(trendRow).flexDirection,width<768?'column':'row');
 assert.equal(all.filter(node=>node.type==='Text'&&typeof node.props.children==='string'&&node.props.children.includes('%')).length,0);
 assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,6);
 assert.equal(all.filter(node=>node.type==='Text'&&node.props.children==="Sep '26").length,2);
 assert.ok(all.filter(node=>node.type==='Svg').every(node=>node.props.width==='100%'));
 }
});

test('unavailable data displays dashes without drawing false zero charts and SVG IDs are unique',()=>{
 const unknown={status:{total:null,twice:null,once:null,notMet:null},clients:{...trend,points:trend.points.map(point=>({...point,count:null})),growth:null},meetings:{...trend,points:trend.points.map(point=>({...point,count:null})),growth:null}};
 const all=nodes(exported.MeetingStatusTrendsSection({data:unknown}));assert.equal(all.filter(node=>node.props?.testID==='trend-point').length,0);
 const full=nodes(exported.MeetingStatusTrendsSection({data:model}));const ids=full.filter(node=>node.type==='LinearGradient').map(node=>node.props.id);assert.equal(new Set(ids).size,2);
});

test('each entire meeting-status card opens its matching category list',()=>{
 const opened=[];
 const all=nodes(exported.MeetingStatusTrendsSection({data:model,onSelectStatus:category=>opened.push(category)}));
 const cards=all.filter(node=>node.type==='Pressable'&&node.props.accessibilityLabel?.includes('in the last 30 days'));
 assert.equal(cards.length,3);
 assert.deepEqual(cards.map(node=>node.props.accessibilityLabel),[
  'Twice Met: 1 lead in the last 30 days',
  'Once Met: 1 lead in the last 30 days',
  'Not Met: 1 lead in the last 30 days',
 ]);
 cards.forEach(card=>card.props.onPress());
 assert.deepEqual(opened,['twice','once','notMet']);
});

test('new analytics section is only inserted inside the SM branch after existing performance',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'../../../../../screens/DashboardScreen.tsx'),'utf8');
 const branch=dashboard.slice(dashboard.indexOf("{role === 'SALES_MANAGER' ? (",dashboard.indexOf('return (',dashboard.indexOf('if (!isSuperAdmin)'))));
 const sm=branch.slice(0,branch.indexOf(') : ('));
 assert.ok(sm.indexOf('MeetingStatusTrendsSection')>sm.indexOf('LeadMeetingPerformanceSection'));
 assert.match(dashboard,/const meetingTrends = useMemo\(\(\) => role === 'SALES_MANAGER'/);
});


test('compact analytics removes the duplicate heading and reduces mobile status height by thirty percent',()=>{
 for(width of [320,430,1440]){
 const all=nodes(exported.MeetingStatusTrendsSection({data:model}));
 assert.equal(all.filter(node=>node.type==='Text'&&node.props.children==='Client Created Trend & Meeting Conducted Trend').length,0);
 for(const title of ['Client Created Trend','Meeting Conducted Trend'])assert.equal(all.filter(node=>node.type==='Text'&&node.props.children===title).length,1);
 const tiles=all.filter(node=>(node.type==='View'||node.type==='Pressable')&&style(node).transform?.some(value=>value.skewX==='-8deg'));
 assert.equal(tiles.length,3);assert.ok(tiles.every(node=>style(node).height===(width<768?87:112)));
 const charts=all.filter(node=>node.type==='View'&&node.props.accessible===true);
 assert.equal(charts.length,2);assert.ok(charts.every(node=>style(node).height===(width<768?56:64)));
 }
});
