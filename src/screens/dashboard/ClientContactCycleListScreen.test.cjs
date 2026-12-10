const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const compile = file => ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const selectors={},groups={};
new Function('exports','require',compile('src/modules/salesManager/dashboard/components/conductedMeetingList.ts'))(selectors,()=>({meetingTitleOrder:()=>1}));
new Function('exports','require',compile('src/screens/dashboard/clientContactCycles.ts'))(groups,()=>selectors);
let snapshot;
const screen={};
const deps={
 react:{useMemo:fn=>fn()},
 'react/jsx-runtime':{jsx:(type,props)=>({type,props})},
 '../../modules/salesManager/dashboard/components/DashboardListScreen':{DashboardListScreen:'List'},
 '../../modules/salesManager/dashboard/components/conductedMeetingList':selectors,
 '../../modules/salesManager/tasks/taskMappers':{mapClientBaseToSalesTask:client=>({clientCode:client.clientCode})},
 './clientContactCycles':{getClientContactCycleDetails:(clients,meetings,employeeCode,index,_now,year)=>groups.getClientContactCycleDetails(clients,meetings,employeeCode,index,new Date(2026,11,9),year)},
 './useClientDashboardData':{useClientDashboardData:()=>snapshot},
};
new Function('exports','require',compile('src/screens/dashboard/ClientContactCycleListScreen.tsx'))(screen,name=>{assert.ok(deps[name],name);return deps[name];});
const render=(metric,extra={})=>screen.ClientContactCycleListScreen({selection:{metric,periodIndex:5,year:2026},employeeCode:'RM1',onBack(){},...extra}).props;
function fixture(){
 snapshot={clientsReady:true,meetingsReady:true,clientError:null,meetingError:null,
 clients:['A','B','C'].map(clientCode=>({clientCode,clientName:`Client ${clientCode}`,assignedSalesPersonCode:'RM1'})),
 meetings:[{meetingCode:'1',clientCode:'A',meetingDate:'2026-11-01'},{meetingCode:'2',clientCode:'A',meetingDate:'2026-12-03'},{meetingCode:'3',clientCode:'B',meetingDate:'2026-10-31'}]
 .map(row=>({...row,meetingConducted:'CONDUCTED',assignedEmployeeCode:'RM1'}))};
}
test('all three list screens preserve the selected period and display the matching records and client details',()=>{
 fixture();
 const total=render('total');
 assert.equal(total.list.id,'client-contact-cycle-list');
 assert.equal(total.list.items.length,2);
 assert.deepEqual(total.list.items.map(row=>row.primaryText),['Client A','Client A']);
 assert.equal(new Set(total.list.items.map(row=>row.id)).size,2);
 assert.equal(total.list.items[1].dateValue,'2026-12-03');
 assert.match(total.list.title,/2026/);
 const unique=render('unique');
 assert.equal(unique.list.items.length,1);
 assert.equal(unique.list.items[0].detailsTask.clientCode,'A');
 assert.equal(unique.list.items[0].dateValue,'2026-12-03');
 assert.equal(unique.list.items[0].dateLabel,new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(2026,11,3,12)));
 assert.ok(!unique.list.items[0].dateLabel.includes('Contacted'));
 assert.deepEqual(render('notMet').list.items.map(row=>row.id),['B','C']);
 assert.deepEqual(total.externalState,{loading:false,error:null});
});
test('loading and errors are propagated and historical cycles exclude later meetings',()=>{
 fixture();
 const earlier=render('total',{selection:{metric:'total',periodIndex:4,year:2026}});
 assert.equal(earlier.list.items.length,1);
 assert.equal(earlier.list.items[0].primaryText,'Client B');
 snapshot.clientsReady=false;
 assert.equal(render('unique').externalState.loading,true);
 assert.equal(render('unique').list.items.length,0);
 snapshot.clientError='Directory unavailable';
 assert.deepEqual(render('notMet').externalState,{loading:false,error:'Directory unavailable'});
});
