const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('./loadTs.cjs');
const {mapRmTeamClient}=loadTs('src/screens/salesTeam/rmTeamListRecords.ts');
test('directory fields populate shared cards without inventing phone, remarks or meeting counts',()=>{
 const mapped=mapRmTeamClient({clientId:10,clientCode:'C10',clientName:'Ten',clientStatus:'ACTIVE',lastConductedMeetingDate:'2026-12-20',nextFollowupDate:'2026-12-30',currentRmName:'RM One',currentScName:'SC Two'},0);
 assert.equal(mapped.task.clientId,10);assert.equal(mapped.task.phone,'');assert.equal(mapped.task.clientMeetingCount,undefined);assert.equal(mapped.task.remarks,'Remarks unavailable');
 assert.equal(mapped.task.lastUpdated,'20 Dec');assert.equal(mapped.task.nextFollowUpDate,'30 Dec');assert.equal(mapped.assignedTo,'RM One / SC Two');
});
test('missing identity is an explicit mapping error',()=>{assert.throws(()=>mapRmTeamClient({clientName:'No ID'},0),/identity is missing/)});
