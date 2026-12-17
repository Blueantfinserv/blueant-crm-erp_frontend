const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const { buildNotMetProspects } = loadTs('src/screens/salesTeam/notMetSelectors.ts');
test('complete weeks, new leads, conducted-only, unique leads and overlapping buckets', () => {
  // Wednesday Dec 16: two weeks Nov 30-Dec 13; four weeks Nov 16-Dec 13.
  const leads = Array.from({length:9}, (_,i)=>({leadId:i+1,leadCode:`L${i+1}`}));
  leads[0].assignmentDate = '2026-12-16';
  const result = buildNotMetProspects([...leads,leads[0],{leadId:10,leadStatus:'CONVERTED'}], [
    {leadId:2,meetingDate:'2026-11-30',meetingConducted:'CONDUCTED'},
    {leadCode:'L3',meetingDate:'2026-11-16',meetingStatus:'COMPLETED'},
    {leadId:4,meetingDate:'2026-12-13T15:00:00',meetingConducted:'CONDUCTED'},
    {leadId:5,meetingDate:'2026-12-14',meetingConducted:'CONDUCTED'},
    {leadId:6,meetingDate:'2026-11-15',meetingConducted:'CONDUCTED'},
    {leadId:7,meetingDate:'2026-12-12',meetingStatus:'COMPLETED',meetingConducted:'NOT_CONDUCTED'},
    {leadId:8,meetingDate:'2026-12-12',meetingStatus:'SCHEDULED'},
    {leadId:9,meetingDate:'2026-12-12',meetingStatus:'CANCELLED'},
  ], '2026-12-16');
  assert.deepEqual(result.notMet2.map(x=>x.leadId),[1,3,5,6,7,8,9]);
  assert.deepEqual(result.notMet4.map(x=>x.leadId),[1,5,6,7,8,9]);
  assert.ok(result.notMet4.every(x=>result.notMet2.includes(x)));
});
test('Monday and year rollover use completed calendar weeks',()=>{
  const lead={leadId:1};
  assert.equal(buildNotMetProspects([lead],[{leadId:1,meetingDate:'2026-12-28',meetingConducted:'CONDUCTED'}],'2027-01-04').notMet2.length,0);
  assert.equal(buildNotMetProspects([lead],[{leadId:1,meetingDate:'2027-01-04',meetingConducted:'CONDUCTED'}],'2027-01-04').notMet2.length,1);
});
