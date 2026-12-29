const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
 compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { isUserConvertedProspect, clientCreatedMetrics } = require('./clientCreatedMetrics.ts');
const own = (leadId, date, extra = {}) => ({leadId,leadCode:`L${leadId}`,leadStatus:'CONVERTED',assignedEmployeeCode:'RM1',audit:{updatedAt:date},...extra});

test('RM and SC targets round cumulative half-clients up and reset each month', () => {
 for (const code of ['RM1', 'SC1']) {
  for (const [day, weekly] of [[1,1],[7,1],[8,1],[14,1],[15,2],[21,2],[22,2],[28,2],[31,2]]) {
   const result = clientCreatedMetrics([], code, 1, new Date(2026, 11, day));
   assert.deepEqual(result.metrics.map(metric => metric.target), [weekly, 2, 2]);
  }
  assert.deepEqual(clientCreatedMetrics([], code, 1, new Date(2027, 0, 1)).metrics.map(metric => metric.target), [1,2,2]);
 }
});

test('team targets round after combining members and handle unavailable or empty teams', () => {
 const { clientCreationTargets } = require('./clientCreationTargets.ts');
 assert.deepEqual([1,8,15,22,31].map(day => clientCreationTargets(day,5).thisWeek), [3,5,8,10,10]);
 assert.deepEqual(clientCreationTargets(15,0), {thisWeek:0,thisMonth:0,lastMonth:0});
 assert.deepEqual(clientCreationTargets(15,null), {thisWeek:undefined,thisMonth:undefined,lastMonth:undefined});
});

test('141 imported client registrations never count as prospect conversions', () => {
 const imported = Array.from({length:141},(_,id)=>({id,clientCode:`C${id}`,createdBySalesPersonCode:'RM1',clientSince:'2026-11-01',createdAt:'2026-11-01'}));
 const result = clientCreatedMetrics(imported,'RM1',1,new Date(2026,11,3));
 assert.deepEqual(result.metrics.map(item=>item.value),[0,0,0]);
 assert.deepEqual(result.trend.points.map(item=>item.count),[0,0]);
});
test('only converted prospects belonging to the logged in RM or SC qualify', () => {
 assert.equal(isUserConvertedProspect(own(1,'2026-12-02'),'RM1',1),true);
 assert.equal(isUserConvertedProspect(own(1,'2026-12-02',{leadStatus:'ALREADY_CLIENT'}),'RM1',1),false);
 assert.equal(isUserConvertedProspect(own(1,'2026-12-02',{leadStatus:'NEW'}),'RM1',1),false);
 assert.equal(isUserConvertedProspect(own(1,'2026-12-02',{assignedEmployeeCode:'RM2'}),'RM1',1),false);
 assert.equal(isUserConvertedProspect(own(1,'2026-12-02',{assignedEmployeeCode:undefined,assignedUserId:1}),'RM1','1'),true);
 assert.equal(isUserConvertedProspect(own(1,'2026-12-02'),undefined,undefined),false);
});
test('card and trend share distinct prospect conversions in each calendar period', () => {
 for(const code of ['RM1','SC1']){
 const records = [own(1,'2026-11-01'),own(2,'2026-11-30'),own(3,'2026-12-01'),own(4,'2026-12-03'),own(1,'2026-11-01'),own(5,'2026-12-04'),own(6,'2026-10-31')].map(lead=>({...lead,assignedEmployeeCode:code}));
 const result=clientCreatedMetrics(records,code,1,new Date(2026,11,3));
 assert.deepEqual(result.metrics.map(item=>[item.period,item.value]),[['thisWeek',3],['thisMonth',2],['lastMonth',2]]);
 assert.deepEqual(result.trend.points.map(item=>[item.month,item.count]),[['2026-11',2],['2026-12',2]]);
 }
});
test('SM conversion workflow date wins over audit updates; imported, assignment and registration dates are ignored', () => {
 const records=[own(1,'2026-12-02'),own(2,undefined,{createdAt:'2026-12-02',clientSince:'2026-12-02',assignmentDate:'2026-12-02'})];
 const meetings=[{leadId:1,leadStatus:'CONVERTED_CLIENT',workflowUpdatedAt:'2026-11-30T09:00:00',meetingDate:'2026-11-28'}];
 const result=clientCreatedMetrics(records,'RM1',1,new Date(2026,11,3),meetings);
 assert.deepEqual(result.metrics.map(item=>item.value),[1,0,1]);
 assert.deepEqual(result.trend.points.map(item=>item.count),[1,0]);
});
