const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function harness(){let slot=0;const state=[],deps=[],cleanups=[],calls=[],timers=new Map();let effects=[],scope='A',listener,tree;const react={useState(initial){const i=slot++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];},useEffect(effect,values){const i=slot++;if(!deps[i]||values.some((v,j)=>v!==deps[i][j])){deps[i]=values;effects.push(()=>{cleanups[i]?.();cleanups[i]=effect();});}}};const summaryCalls=[];const api={getSalesDashboardSummary(signal){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});summaryCalls.push({signal,resolve,reject});return promise;},getSalesTeamMembers(signal){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});calls.push({signal,resolve,reject});return promise;}};const node=(type,props)=>({type,props:props||{}}),out={};const native={StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:1400}),Pressable:'Pressable',Text:'Text',View:'View'};
 new Function('require','exports','setTimeout','clearTimeout',compile('src/screens/SalesTeamLeaderDashboard.tsx'))(name=>name==='react'?react:name==='react/jsx-runtime'?{jsx:node,jsxs:node}:name==='react-native'?native:name.includes('SecureStorageService')?{SecureStorageService:{getSessionScope:()=>scope,subscribeSessionChanges:fn=>{listener=fn;return()=>{};}}}:name.includes('greeting')?{dashboardGreeting:()=> 'Good Morning',nextGreetingDelay:()=>1000}:name.includes('TodayOverviewCard')?{TodayOverviewCard:'MemberCard'}:name.includes('theme')?{theme:{colors:{text:'#123'}}}:{meetingApi:api},out,fn=>{const id=timers.size+1;timers.set(id,fn);return id;},id=>timers.delete(id));
 const render=()=>{slot=0;effects=[];tree=out.SalesTeamLeaderDashboard({user:{id:81,fullName:'Alok Kumar',role:'SM_TL'}});effects.forEach(fn=>fn());return tree;};
 const all=(n,result=[])=>{if(Array.isArray(n))n.forEach(v=>all(v,result));else if(n&&typeof n==='object'){result.push(n);all(n.props?.children,result);}return result;};
 return{calls,summaryCalls,state,render,allCards:()=>all(tree),prospect:()=>all(tree).find(n=>n.type==='MemberCard'&&n.props.card.id==='all-prospect').props.card,card:()=>all(tree).find(n=>n.type==='MemberCard').props.card,tick:()=>new Promise(r=>setImmediate(r)),session(){scope='B';listener();},unmount(){cleanups.forEach(fn=>fn?.());}};}
test('member count retains one list request alongside an independent summary request; rerenders do not refetch',async()=>{
 const h=harness();h.render();assert.equal(h.calls.length,1);h.calls[0].resolve({data:[{employeeId:37,roleCode:'SALES_MANAGER'},{employeeId:42,roleCode:'SM'},{employeeId:37,roleCode:'SM'},{employeeId:81,roleCode:'SM_TL'},{employeeId:9,roleCode:'RELATIONSHIP_MANAGER'}]});await h.tick();h.render();assert.equal(h.card().value,2);assert.equal(h.calls.length,1);h.render();assert.equal(h.calls.length,1);h.unmount();
});
test('an empty team displays zero, while failed requests never fabricate a zero count',async()=>{
 const h=harness();h.render();h.calls[0].resolve({data:[]});await h.tick();h.render();assert.equal(h.card().value,0);h.unmount();
 const failed=harness();failed.render();failed.calls[0].reject(Error('Unavailable'));await failed.tick();failed.render();assert.equal(failed.card().value,'\u2014');failed.unmount();
});
test('account change aborts the old request and prevents stale members from being displayed',async()=>{
 const h=harness();h.render();const old=h.calls[0];h.session();h.render();assert.ok(old.signal.aborted);old.resolve({data:[{employeeId:37,roleCode:'SM'}]});await h.tick();h.render();assert.equal(h.card().value,'...');h.calls[1].resolve({data:[]});await h.tick();h.render();assert.equal(h.card().value,0);h.unmount();
});

test('All Prospect reads only the backend team total, not own or legacy counts',async()=>{
 const h=harness();h.render();assert.equal(h.prospect().value,'...');assert.equal(h.summaryCalls.length,1);
 h.summaryCalls[0].resolve({data:{totalMeetings:999,ownDashboardMetrics:{totalLeads:10},teamMetrics:{totalLeads:441}}});
 await h.tick();h.render();assert.equal(h.prospect().value,441);h.render();assert.equal(h.summaryCalls.length,1);h.unmount();
});
test('zero leads is valid, but missing, negative or failed totals stay unavailable and retry only the summary',async()=>{
 for(const data of [{teamMetrics:{totalLeads:0}},{teamMetrics:{totalLeads:-1}},{ownDashboardMetrics:{totalLeads:123}},{}]){
  const h=harness();h.render();h.summaryCalls[0].resolve({data});await h.tick();h.render();
  assert.equal(h.prospect().value,data.teamMetrics?.totalLeads===0?0:'\u2014');h.unmount();
 }
 const h=harness();h.render();h.summaryCalls[0].reject(Error('Unavailable'));await h.tick();h.render();
 assert.equal(h.prospect().value,'\u2014');
 const retry=h.allCards().find(n=>n.type==='Pressable');retry.props.onPress();h.render();
 assert.equal(h.summaryCalls.length,2);assert.equal(h.calls.length,1);h.unmount();
});
test('account changes abort both requests and never display the previous team lead total',async()=>{
 const h=harness();h.render();const old=h.summaryCalls[0];h.session();h.render();assert.ok(old.signal.aborted);
 old.resolve({data:{teamMetrics:{totalLeads:441}}});await h.tick();h.render();assert.equal(h.prospect().value,'...');
 h.summaryCalls[1].resolve({data:{teamMetrics:{totalLeads:52}}});await h.tick();h.render();assert.equal(h.prospect().value,52);h.unmount();
});
