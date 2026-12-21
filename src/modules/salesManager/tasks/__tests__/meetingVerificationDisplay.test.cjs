const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const out={};new Function('require','exports',ts.transpileModule(fs.readFileSync('src/modules/salesManager/tasks/meetingVerificationDisplay.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(require,out);
const display=out.meetingVerificationDisplay;
const conducted=out.meetingConductedDisplay;
const isVerifiedAndConducted=out.isVerifiedAndConductedMeeting;
const verifiedConductedCount=out.getVerifiedConductedMeetingCount;
const stageLabel=out.meetingStageLabelForCount;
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

test('conducted status is independent from PC verification status',()=>{
 assert.deepEqual(conducted({meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'}),{conducted:true,label:'Conducted'});
 assert.deepEqual(conducted({meetingStatus:'COMPLETED',meetingConducted:'NOT_CONDUCTED'}),{conducted:false,label:'Not Conducted'});
 assert.deepEqual(conducted({meetingStatus:'COMPLETED'}),{conducted:true,label:'Conducted'});
 assert.deepEqual(conducted({meetingStatus:'SCHEDULED'}),{conducted:false,label:'Not Conducted'});
});
test('only verified and conducted meetings count toward the completed stage',()=>{
 const meetings=[
  {meetingTitle:'Intro Meeting',verificationStatus:'VERIFIED',meetingConducted:'CONDUCTED'},
  {meetingTitle:'1st Meeting',verificationStatus:'VERIFIED',meetingConducted:'CONDUCTED'},
  {meetingTitle:'2nd Meeting',verificationStatus:'VERIFIED',meetingConducted:'NOT_CONDUCTED'},
  {meetingTitle:'2nd Meeting',verificationStatus:'REJECTED',meetingConducted:'CONDUCTED'},
  {meetingTitle:'5th Meeting',verificationStatus:'VERIFIED',meetingConducted:'CONDUCTED'},
  {meetingTitle:'7th Meeting',verificationStatus:'PENDING',meetingConducted:'CONDUCTED'},
 ];
 assert.deepEqual(meetings.map(isVerifiedAndConducted),[true,true,false,false,true,false]);
 assert.equal(verifiedConductedCount(meetings),3);
 assert.equal(stageLabel(verifiedConductedCount(meetings)),'3rd Meeting');
 assert.equal(stageLabel(5),'5th Meeting');
 assert.equal(stageLabel(11),'11th Meeting');
 assert.equal(stageLabel(0),'Intro Meeting');
 assert.equal(stageLabel(-1),undefined);
});
test('history badge layouts keep labels unwrapped and place them below titles on mobile',()=>{
 const details=fs.readFileSync('src/modules/salesManager/tasks/SalesManagerLeadDetailScreen.tsx','utf8');
 const coordinator=fs.readFileSync('src/screens/salesCoordinator/components/LeadHistory.tsx','utf8');
 const detailStyles=details.slice(details.indexOf('  historyStatus:'),details.indexOf('  historyMeta:'));
 const coordinatorStyles=fs.readFileSync('src/screens/salesCoordinatorStyles.ts','utf8');
 const coordinatorBadgeStyles=coordinatorStyles.slice(coordinatorStyles.indexOf('  meetingStatusRow:'),coordinatorStyles.indexOf('  statusCompleted:'));
 assert.doesNotMatch(detailStyles,/maxWidth:\s*['"]\d+%/);
 assert.match(detailStyles,/mobileHistoryTop:\s*\{\s*flexDirection:\s*'column'/);
 assert.match(coordinatorBadgeStyles,/meetingStatusRowCompact:\s*\{\s*justifyContent:\s*'flex-start'/);
 assert.match(details,/Text numberOfLines=\{1\} style=\{\[styles\.historyStatus/);
 assert.match(coordinator,/Text numberOfLines=\{1\} style=\{\[historyStyles\.meetingStatus/);
});
