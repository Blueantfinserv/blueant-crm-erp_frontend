const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../salesTeam/__tests__/loadTs.cjs');
const {getConductedMeetingTime:time}=loadTs('src/screens/dashboard/conductedMeetingTime.ts');

test('PC verification timestamps take precedence over submission and scheduled times',()=>{
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'2026-12-21T14:35:59',updatedAt:'2026-12-21T09:20:00',meetingTime:'08:00'}),'14:35');
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'2026-12-21T09:05:59Z'}),'14:35');
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'2026-12-21T14:35:59+05:30'}),'14:35');
 assert.equal(time({verificationStatus:'VERIFIED',verification:{verificationStatus:'VERIFIED',verifiedAt:'2026-12-21T15:00:00'},verifiedAt:'2026-12-21T14:35:00'}),'15:00');
});
test('pending lead meetings use workflow submission updates rather than scheduling time',()=>{
 assert.equal(time({leadId:1,verificationStatus:'PENDING',workflowUpdatedAt:'2026-12-21T11:27:41',updatedAt:'2026-12-21T11:28:00',createdAt:'2026-12-20T09:00:00'}),'11:27');
 assert.equal(time({leadId:1,verificationStatus:'PENDING',updatedAt:'2026-12-21T11:28:00',meetingTime:'09:00'}),'11:28');
 assert.equal(time({leadId:1,verificationStatus:'PENDING',createdAt:'2026-12-20T09:00:00',meetingTime:'09:00'}),null);
 assert.equal(time({clientCode:'C1',verificationStatus:'PENDING',createdAt:'2026-12-21T10:45:33'}),'10:45');
});
test('missing or invalid timestamps never produce guessed PC times or midnight',()=>{
 assert.equal(time({verificationStatus:'VERIFIED',updatedAt:'2026-12-21T11:00:00',createdAt:'2026-12-21T08:00:00',meetingTime:'09:00'}),null);
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'invalid'}),null);
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'2026-12-21'}),null);
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'2026-12-21T24:00:00'}),null);
 assert.equal(time({verificationStatus:'VERIFIED',verifiedAt:'2026-12-21T18:30:15Z'}),'00:00');
 assert.equal(time({verificationStatus:'VERIFIED',verification:{verificationStatus:'PENDING'},updatedAt:'2026-12-21T12:34:56',verifiedAt:'2026-12-21T14:00:00'}),'12:34');
});
