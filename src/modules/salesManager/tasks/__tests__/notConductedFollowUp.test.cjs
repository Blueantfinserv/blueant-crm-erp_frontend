const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../../../../screens/salesTeam/__tests__/loadTs.cjs');
const {getNotConductedFollowUp}=loadTs('src/utils/notConductedFollowUp.ts');
for(let weekday=0;weekday<7;weekday++){
 test(`SC follow-up from weekday ${weekday} is strictly the coming Saturday`,()=>{
  const now=new Date(2026,11,20+weekday,23,59);
  const original=now.getTime();
  const option=getNotConductedFollowUp('SALES_COORDINATOR',now);
  const date=new Date(`${option.value}T00:00:00`);
  assert.equal(date.getDay(),6);
  const expected=new Date(2026,11,weekday===6?33:26);
  assert.equal(date.getTime(),expected.getTime());
  assert.equal(option.label,'Coming Saturday');
  assert.equal(now.getTime(),original);
 });
}
test('Saturday rolls across the year to next Saturday',()=>{
 assert.equal(getNotConductedFollowUp('SALES_COORDINATOR',new Date(2026,0,31)).value,'2026-02-07');
 assert.equal(getNotConductedFollowUp('SALES_COORDINATOR',new Date(2026,11,31)).value,'2027-01-02');
 assert.equal(getNotConductedFollowUp('SALES_COORDINATOR',new Date(2028,1,28)).value,'2028-03-04');
});
test('other roles retain tomorrow',()=>{
 for(const role of ['RELATIONSHIP_MANAGER','SALES_MANAGER',undefined]){
  const option=getNotConductedFollowUp(role,new Date(2026,11,26));
  assert.equal(option.value,'2026-12-27');assert.equal(option.label,'Tomorrow');
 }
});
