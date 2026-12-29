const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');
const page = (content, number = 0, total = content.length, size = 100) => ({ data: { content, pageNumber: number, pageSize: size, totalElements: total, totalPages: Math.ceil(total / size) } });
function fixture({ fail = false, pending, members } = {}) {
  let clear; const calls = []; let active = 0, peak = 0;
  const capture = async (name, args, result) => { calls.push({ name, args }); peak = Math.max(peak, ++active); await new Promise(resolve => setImmediate(resolve)); active--; return result; };
  const store = loadTs('src/screens/salesTeam/teamCreatedClientsStore.ts', {
    'src/services/SecureStorageService.ts': { SecureStorageService: { subscribeSessionChanges: fn => { clear = fn; } } },
    'src/modules/salesManager/dashboard/meetingTrends.ts': {
      getWeeklyTrendRange: () => ({ fromDate: '2026-09-28', toDate: '2026-12-16' }),
    },
    'src/api/meeting.ts': { meetingApi: {
      getSalesTeamMembers: (...args) => capture('members', args, { data: members ?? [{ employeeId: 10, employeeCode: 'SM10', roleCode: 'SALES_MANAGER' }, { employeeId: 20, employeeCode: 'SM20', roleCode: 'SALES_MANAGER' }, { employeeId: 99, roleCode: 'SM_TL' }] }),
      getTeamConductedMeetings: (...args) => pending ? pending(...args) : capture('meetings', args, page([{ id: 1, leadId: 1, meetingCode: 'M1', meetingDate: '2026-12-16', meetingStatus: 'COMPLETED', meetingConducted: 'CONDUCTED' }, { id: 2, leadId: 2, meetingCode: 'M2', meetingDate: '2026-12-12', meetingStatus: 'COMPLETED', meetingConducted: 'CONDUCTED' }])),
      getTeamConversions: () => { throw new Error('Empty conversion aggregate must not be used'); },
      getMeeting: () => { throw new Error('No row details'); }, getHistory: () => { throw new Error('No row history'); },
    } },
    'src/api/leadSearch.ts': { leadSearchApi: { search: async (body, signal) => {
      if (fail) throw new Error('Lead list failed');
      const content = body.filter.assignedUserId === 10 && body.filter.leadStatus === 'CONVERTED' ? [{ leadId: 1, assignedUserId: 10, leadStatus: 'CONVERTED' }]
        : body.filter.assignedUserId === 20 && body.filter.leadStatus === 'ALREADY_CLIENT' ? [{ leadId: 2, assignedUserId: 20, leadStatus: 'ALREADY_CLIENT' }, { leadId: 999, assignedUserId: 999, leadStatus: 'ALREADY_CLIENT' }] : [];
      return capture('leads', [body, signal], page(content));
    } } },
  });
  return { ...store, calls, peak: () => peak, logout: () => clear() };
}
test('Converted lead/meeting lists build one shared cached result with bounded parallel requests', async () => {
  const store = fixture(); const first = store.loadTeamCreatedClients('A', '2026-12-16');
  assert.equal(store.getTeamCreatedClients('A').records, null); await first;
  const value = store.getTeamCreatedClients('A'); assert.equal(value.error, null); assert.equal(value.records.length, 2); assert.equal(value.members.length, 2);
  assert.equal(store.calls.filter(call => call.name === 'leads').length, 4); assert.ok(store.peak() <= 3);
  const meetingCall = store.calls.find(call => call.name === 'meetings'); assert.deepEqual(meetingCall.args.slice(0, 3), [{ fromDate: '2026-09-28', toDate: '2026-12-16' }, 0, 100]);
  const count = store.calls.length, originalNow = Date.now;
  Date.now = () => originalNow() + 120_000;
  try { await store.loadTeamCreatedClients('A', '2026-12-16'); } finally { Date.now = originalNow; }
  assert.equal(store.calls.length, count);
});
test('Source failures show an error rather than fabricated zero counts', async () => {
  const store = fixture({ fail: true }); await store.loadTeamCreatedClients('A', '2026-12-16'); const value = store.getTeamCreatedClients('A'); assert.equal(value.records, null); assert.match(value.error, /Lead list failed/);
});
test('team meeting history is not filtered by the team leader ID and manager records are normalized', async () => {
  const store = fixture({ members: [
    { employeeId: '10', employeeCode: 'SM10', roleCode: 'ROLE_SALES_MANAGER' },
    { employeeId: 20, employeeCode: 'SM20', roleCode: ' sales manager ' },
  ] });
  await store.loadTeamCreatedClients('mapped-scope', '2026-12-16');
  const value = store.getTeamCreatedClients('mapped-scope');
  const meetingCall = store.calls.find(call => call.name === 'meetings');

  assert.deepEqual(meetingCall.args[0], { fromDate: '2026-09-28', toDate: '2026-12-16' });
  assert.ok(!Object.hasOwn(meetingCall.args[0], 'smEmployeeId') && !Object.hasOwn(meetingCall.args[0], 'smTlEmployeeId'));
  assert.deepEqual(value.members.map(member => member.employeeId), [10, 20]);
});
test('Lead searches start before the first meeting page finishes loading', async () => {
  let finishMeetings;
  const store = fixture({ pending: () => new Promise(resolve => { finishMeetings = resolve; }) });
  const loading = store.loadTeamCreatedClients('A', '2026-12-16');
  for (let turn=0;turn<20 && store.calls.filter(call=>call.name==='leads').length<4;turn++) await new Promise(resolve=>setImmediate(resolve));
  assert.equal(store.calls.filter(call => call.name === 'leads').length, 4);
  finishMeetings(page([]));
  await loading;
  assert.equal(store.getTeamCreatedClients('A').error, null);
});
test('Logout aborts list requests and ignores a late response', async () => {
  let finish, signal;
  const store = fixture({ pending: (...args) => { signal = args[3]; return new Promise(resolve => { finish = resolve; }); } });
  const loading = store.loadTeamCreatedClients('A', '2026-12-16'); store.logout(); finish(page([])); await loading; assert.equal(signal.aborted, true); assert.equal(store.getTeamCreatedClients('A').records, null);
});


test('client creation dates and counts remain identical while respecting the 100-row limit', async () => {
 const history=Array.from({length:1701},(_,index)=>({id:index+1,leadId:index===1?2:1,meetingCode:`H-${index}`,meetingDate:index===0?'2026-12-16':index===1?'2026-12-12':'2026-12-01',meetingStatus:'COMPLETED',meetingConducted:'CONDUCTED'}));
 const results=[];
 for(const cap of [50,100]){
  let requests=0;
  const store=fixture({pending:async(filter,number,requested)=>{
   assert.ok(requested<=100);requests++;const size=Math.min(cap,requested);
   assert.deepEqual(filter,{fromDate:'2026-09-28',toDate:'2026-12-16'});
   return page(history.slice(number*size,(number+1)*size),number,history.length,size);
  }});
  await store.loadTeamCreatedClients('bulk-comparison','2026-12-16');
  const value=store.getTeamCreatedClients('bulk-comparison');assert.equal(value.error,null);assert.equal(value.records.length,2);
  assert.ok(store.calls.filter(call=>call.name==='leads').every(call=>call.args[0].size===100));
  results.push({requests,records:value.records});
 }
 assert.deepEqual(results[0].records,results[1].records);
 assert.equal(results[0].requests,35);assert.equal(results[1].requests,18);
});
