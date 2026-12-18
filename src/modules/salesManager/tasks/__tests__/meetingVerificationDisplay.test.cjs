const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const out={};new Function('require','exports',ts.transpileModule(fs.readFileSync('src/modules/salesManager/tasks/meetingVerificationDisplay.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(require,out);
const display=out.meetingVerificationDisplay;
test('completed conducted meeting with nested rejection displays Not Verified and its reason',()=>{
 const meeting={meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED',verification:{verificationStatus:'REJECTED',verifiedBy:'PC',verifiedAt:'2026-12-18',rejectionReason:'Testing 1'}};
 assert.deepEqual(display(meeting),{status:'REJECTED',label:'Not Verified',reason:'Testing 1'});
 assert.equal(meeting.meetingStatus,'COMPLETED');
});
test('current nested decision takes precedence over an old flattened verification status',()=>{
 assert.equal(display({verificationStatus:'VERIFIED',verification:{verificationStatus:'REJECTED'}}).label,'Not Verified');
 assert.equal(display({verificationStatus:'REJECTED',rejectionReason:'old',verification:{verificationStatus:'VERIFIED',rejectionReason:null}}).reason,undefined);
});
test('flattened history remains compatible and missing verification never implies verified',()=>{
 assert.equal(display({verificationStatus:'REJECTED',rejectionReason:' Wrong answers '}).reason,'Wrong answers');
 assert.equal(display({meetingStatus:'COMPLETED'}).label,undefined);
 assert.equal(display({verificationStatus:'PENDING'}).label,'Pending Verification');
 assert.equal(display({verificationStatus:'VERIFIED'}).label,'Verified');
});
