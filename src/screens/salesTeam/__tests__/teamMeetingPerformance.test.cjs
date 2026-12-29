const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const meetingHelperMocks = {
  'src/modules/salesManager/tasks/taskMappers.ts': { meetingTitleOrder: () => 1 },
  'src/modules/salesManager/tasks/taskMeetingSelectors.ts': {
    getActionableTaskMeetings: () => [],
    isHiddenCompletedLead: status => status === 'CONVERTED' || status === 'ALREADY_CLIENT',
    isRemovedLead: status => status === 'REMOVED' || status === 'NOT_INTERESTED',
  },
};

const performanceModule = () => loadTs('src/screens/salesTeam/teamMeetingPerformance.ts', meetingHelperMocks);
const makeMeeting = (meetingCode, leadId, extra = {}) => ({
  meetingCode,
  leadId,
  meetingDate: '2026-12-10',
  meetingStatus: 'COMPLETED',
  meetingConducted: 'CONDUCTED',
  verificationStatus: 'VERIFIED',
  ...extra,
});

test('team scorecard counts only active-prospect meetings in the graph while retaining full history for summaries', () => {
  const { getTeamMeetingPerformance } = performanceModule();
  const result = getTeamMeetingPerformance([
    makeMeeting('A1', 1),
    makeMeeting('A1', 1),
    makeMeeting('A2', 1, { meetingDate: '2026-12-11' }),
    makeMeeting('A3', 1, { verificationStatus: 'PENDING' }),
    makeMeeting('A4', 1, { meetingConducted: 'NOT_CONDUCTED' }),
    makeMeeting('B1', 2),
  ], [
    { leadId: 1, leadStatus: 'ASSIGNED' },
    { leadId: 2, leadStatus: 'CONVERTED' },
  ]);
  assert.deepEqual(result.meetingCounts, [1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(result.meetingsByCount[0].map(meeting => meeting.leadId).sort(), [1]);
  assert.deepEqual(result.meetingsByCount[1].map(meeting => meeting.leadId), [1]);
  assert.equal(result.meetingsByCount[1][0].meetingCode, 'A2');
  assert.deepEqual(result.outsideMeetingCounts, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(result.totalMeetingCount, 2);
  assert.equal(result.conductedMeetings.length, 3);
  assert.equal(result.periodMeetings.length, 4);
  assert.ok(result.periodMeetings.some(meeting => meeting.meetingCode === 'A3' && meeting.verificationStatus === 'PENDING'));
  assert.ok(result.periodMeetings.every(meeting => meeting.meetingCode !== 'A4'));
});

function createHookHarness(api) {
  const states = [];
  const effects = [];
  let cursor = 0;
  const module = loadTs('src/screens/salesTeam/useTeamMeetingPerformance.ts', {
    ...meetingHelperMocks,
    'src/api/meeting.ts': { meetingApi: api },
    'src/services/SecureStorageService.ts': { SecureStorageService: { subscribeSessionChanges: () => () => {} } },
    'src/screens/salesTeam/teamProspectStore.ts': { teamProspectScope: userId => String(userId) },
    'src/modules/salesManager/dashboard/meetingTrends.ts': { getWeeklyTrendRange: () => ({ fromDate: '2026-09-28' }) },
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useEffect: effect => effects.push(effect),
    },
  });
  return {
    effects,
    reset: () => { states.length = 0; cursor = 0; effects.length = 0; },
    render: (...args) => {
      cursor = 0;
      effects.length = 0;
      return module.useTeamMeetingPerformance(...args);
    },
  };
}

test('team scorecard loads every history page before publishing the cumulative counts', async () => {
  const calls = [];
  const api = {
    getTeamConductedMeetings: async (filter, page, size, signal) => {
      calls.push({ filter, page, size, signal });
      if (page === 0) return { data: {
        content: Array.from({ length: 100 }, (_, index) => makeMeeting(`A${index}`, 1)),
        pageNumber: 0, pageSize: 100, totalElements: 101, totalPages: 2,
      } };
      return { data: {
        content: [makeMeeting('B1', 2)],
        pageNumber: 1, pageSize: 100, totalElements: 101, totalPages: 2,
      } };
    },
  };
  const hook = createHookHarness(api);
  const prospects = [{ leadId: 1, assignmentDate: '2024-01-03' }];
  assert.equal(hook.render(701, '2026-12-16', prospects).loading, true);
  const cleanup = hook.effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  const result = hook.render(701, '2026-12-16', prospects);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(call => call.page), [0, 1]);
  assert.equal(calls[0].size, 100);
  assert.equal(calls[1].size, 100);
  assert.ok(calls.every(call => call.filter.fromDate === '2024-01-03' && call.filter.toDate === '2026-12-16'
    && !Object.hasOwn(call.filter, 'smEmployeeId') && !Object.hasOwn(call.filter, 'smTlEmployeeId')));
  assert.deepEqual(result.meetingCounts, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(result.outsideMeetingCounts, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(result.totalMeetingCount, 100);
  assert.equal(result.error, null);
  cleanup();
  assert.equal(calls[0].signal.aborted, true);
});

test('team scorecard does not publish partial counts when a history page fails', async () => {
  const api = {
    getTeamConductedMeetings: async (_filter, page) => {
      if (page === 0) return { data: {
        content: [makeMeeting('A1', 1)],
        pageNumber: 0, pageSize: 100, totalElements: 2, totalPages: 2,
      } };
      throw new Error('Second page unavailable.');
    },
  };
  const hook = createHookHarness(api);
  const prospects = [{ leadId: 1, assignmentDate: '2024-01-03' }];
  hook.render(701, '2026-12-16', prospects);
  const cleanup = hook.effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  const result = hook.render(701, '2026-12-16', prospects);
  assert.equal(result.loading, false);
  assert.match(result.error, /Second page unavailable/);
  assert.ok(result.meetingCounts.every(count => count === null));
  assert.equal(result.totalMeetingCount, null);
  cleanup();
});

test('completed team meeting history is reused after the scorecard hook remounts', async () => {
  const calls = [];
  const api = {
    getTeamConductedMeetings: async (_filter, page) => {
      calls.push(page);
      return { data: {
        content: [makeMeeting('A1', 1)],
        pageNumber: 0, pageSize: 100, totalElements: 1, totalPages: 1,
      } };
    },
  };
  const hook = createHookHarness(api);
  const prospects = [{ leadId: 1, assignmentDate: '2024-01-03' }];
  hook.render(9181, '2026-12-16', prospects);
  const cleanup = hook.effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(hook.render(9181, '2026-12-16', prospects).loading, false);
  cleanup();

  hook.reset();
  hook.render(9181, '2026-12-16', prospects);
  hook.effects[0]();
  const result = hook.render(9181, '2026-12-16', prospects);
  assert.equal(result.loading, false);
  assert.equal(result.meetingsByCount[0][0].meetingCode, 'A1');
  assert.deepEqual(calls, [0]);
});

test('empty active-prospect lists still load team meetings for the weekly trend', async () => {
  const calls = [];
  const api = {
    getTeamConductedMeetings: async (filter, page) => {
      calls.push({ filter, page });
      return { data: {
        content: [makeMeeting('OUTSIDE1', 42)],
        pageNumber: 0, pageSize: 100, totalElements: 1, totalPages: 1,
      } };
    },
  };
  const hook = createHookHarness(api);
  hook.render(9184, '2026-12-16', []);
  const cleanup = hook.effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  const result = hook.render(9184, '2026-12-16', []);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].filter, { fromDate: '2026-09-28', toDate: '2026-12-16', verificationStatuses: ['PENDING', 'VERIFIED'] });
  assert.equal(result.conductedMeetings.length, 1);
  cleanup();
});

test('exact-frequency lists equal adjacent cumulative differences, including ten versus eleven meetings',()=>{
 const {getTeamMeetingPerformance}=performanceModule();
 const records=[makeMeeting('ONE',1),makeMeeting('TWO-A',2),makeMeeting('TWO-B',2),...Array.from({length:11},(_,i)=>makeMeeting(`MANY-${i}`,3)),makeMeeting('CONVERTED',4)];
 const result=getTeamMeetingPerformance(records,[{leadId:1},{leadId:2},{leadId:3},{leadId:4,leadStatus:'CONVERTED'}]);
 assert.deepEqual(result.meetingCounts.slice(0,3),[3,2,1]);
 assert.deepEqual(result.exactMeetingCounts.slice(0,3),[1,1,0]);
 assert.deepEqual(result.exactMeetingsByCount[0].map(row=>row.leadId),[1]);
 assert.deepEqual(result.exactMeetingsByCount[1].map(row=>row.leadId),[2]);
 assert.equal(result.exactMeetingCounts[9],0);
 assert.equal(result.meetingCounts[9],1);
});


test('meeting history preserves results under smaller server caps and the hard 100-row limit', async () => {
  const records=Array.from({length:1701},(_,index)=>makeMeeting(`BATCH-${index}`,index%5+1));
  const prospects=Array.from({length:5},(_,index)=>({leadId:index+1,assignmentDate:'2024-01-03'}));
  const results=[];
  for (const cap of [50,100]) {
    const calls=[];
    const hook=createHookHarness({getTeamConductedMeetings:async(filter,page,requested)=>{
      assert.ok(requested<=100); calls.push({filter,page,requested}); const size=Math.min(cap,requested);
      return {data:{content:records.slice(page*size,(page+1)*size),pageNumber:page,pageSize:size,totalElements:records.length,totalPages:Math.ceil(records.length/size)}};
    }});
    hook.render(701,'2026-12-16',prospects); const stop=hook.effects[0]();
    await new Promise(resolve=>setImmediate(resolve));
    const result=hook.render(701,'2026-12-16',prospects);
    assert.equal(result.error,null); assert.equal(result.loading,false);
    assert.ok(calls.every(call=>JSON.stringify(call.filter)===JSON.stringify({fromDate:'2024-01-03',toDate:'2026-12-16',verificationStatuses:['PENDING','VERIFIED']})));
    results.push({calls:calls.length,result}); stop();
  }
  assert.equal(results[0].calls,35);assert.equal(results[1].calls,18);
  for(const key of ['meetingCounts','exactMeetingCounts','outsideMeetingCounts','totalMeetingCount','conductedMeetings','periodMeetings']) assert.deepEqual(results[0].result[key],results[1].result[key]);
});
