const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
const snippet=source.slice(source.indexOf('  const clearMeetingFilters ='),source.indexOf('  const contentLoading ='));
const code=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;

for(const tab of ['today','responses','tasks'])test(`${tab}: Clear Filter resets search, column filters and page without resetting other tabs`,()=>{
 const state={todaySearch:'client',todayFilters:{employeeName:'RM'},page:3,verifiedSearch:'pending query',verifiedFilters:{meetingTitle:'Intro Meeting'},reset:4,
  taskSearch:'person',taskStatus:'PENDING',taskFilters:{employeeRole:'RM'},taskPage:2};
 let cancelled=0;
 const ctx={tab,setTodaySearch:value=>state.todaySearch=value,setTodayColumnFilters:value=>state.todayFilters=value,setMobileMeetingPage:value=>state.page=value,
  cancelVerifiedSearch:()=>cancelled++,applyVerifiedSearch:value=>{state.verifiedSearch=value;state.page=0;},setResponseColumnFilters:value=>state.verifiedFilters=value,
  setVerifiedSearchReset:update=>state.reset=update(state.reset),setTaskSearch:value=>state.taskSearch=value,setStatusFilter:value=>state.taskStatus=value,
  setTaskColumnFilters:value=>state.taskFilters=value,setTaskPage:value=>state.taskPage=value};
 new Function('ctx','with(ctx){'+code+';return clearMeetingFilters;}')(ctx)();
 if(tab==='today'){
  assert.equal(state.todaySearch,'');assert.deepEqual(state.todayFilters,{});assert.equal(state.page,0);
  assert.equal(state.verifiedSearch,'pending query');assert.equal(state.taskSearch,'person');
 }else if(tab==='responses'){
  assert.equal(cancelled,1);assert.equal(state.verifiedSearch,'');assert.deepEqual(state.verifiedFilters,{});assert.equal(state.page,0);assert.equal(state.reset,5);
  assert.equal(state.todaySearch,'client');assert.equal(state.taskSearch,'person');
  assert.match(source,/<VerifiedMeetingSearchControls key=\{verifiedSearchReset\}/,'pending local draft is discarded along with its debounce cleanup');
 }else{
  assert.equal(state.taskSearch,'');assert.equal(state.taskStatus,'ALL');assert.deepEqual(state.taskFilters,{});assert.equal(state.taskPage,0);
  assert.equal(state.todaySearch,'client');assert.equal(state.verifiedSearch,'pending query');
 }
});
