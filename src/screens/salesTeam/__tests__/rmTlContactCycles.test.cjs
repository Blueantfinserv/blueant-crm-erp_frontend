const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const members = [
  { employeeId: 1, employeeCode: 'RM1', roleCode: 'RELATIONSHIP_MANAGER' },
  { employeeId: 2, employeeCode: 'SC2', roleCode: 'SALES_COORDINATOR' },
];
const labels = ['Jan–Feb', 'Mar–Apr', 'May–Jun', 'Jul–Aug', 'Sep–Oct', 'Nov–Dec'];
const settle = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const states = [], effects = [], requests = [];
  let cursor = 0;
  const dependencies = {
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useEffect: effect => effects.push(effect),
      useCallback: callback => callback,
    },
    'src/api/meeting.ts': {
      meetingApi: {
        getRmTlDashboardSummary: (filter, signal) => new Promise((resolve, reject) => requests.push({ filter, signal, resolve, reject })),
      },
    },
    'src/services/SecureStorageService.ts': {
      SecureStorageService: { getSessionScope: () => 'test-session', subscribeSessionChanges: () => () => {} },
    },
    'src/screens/dashboard/clientContactCycles.ts': { contactCycleLabels: labels },
    'src/screens/salesTeam/rmTeamTotals.ts': {
      rmTeamMemberFilter: (_team, selectedId) => selectedId === 1 ? { rmEmployeeId: 1 } : { rmEmployeeIds: [1], scEmployeeIds: [2] },
    },
    'src/screens/salesTeam/taskSelectors.ts': { teamCalendarDate: () => '2026-12-26' },
  };
  const { useRmTlContactCycles } = loadTs('src/screens/salesTeam/useRmTlContactCycles.ts', dependencies);
  return {
    requests,
    effects,
    render: (selectedId, loading = false, error = null) => {
      cursor = 0;
      return useRmTlContactCycles(86, members, selectedId, true, loading, error);
    },
    remount: () => { states.length = 0; effects.length = 0; },
  };
}

function reply(request, data, echoRange = true) {
  const contactRecency = data.contactRecency && {
    ...(echoRange ? { fromDate: request.filter.fromDate, toDate: request.filter.toDate } : {}),
    ...data.contactRecency,
  };
  request.resolve({ data: { combinedTeamClientMetrics: { ...data, ...(contactRecency ? { contactRecency } : {}) } } });
}

test('contact coverage loads selected range summary and separates physical/phone unique clients', async () => {
  const h = harness();
  h.render();
  h.effects[0]();
  assert.equal(h.requests.length, 3);
  assert.deepEqual(h.requests.map(request => request.filter), [
    { rmEmployeeIds: [1], scEmployeeIds: [2], fromDate: '2026-11-01', toDate: '2026-12-26' },
    { rmEmployeeIds: [1], scEmployeeIds: [2], fromDate: '2026-11-01', toDate: '2026-12-26', meetingModes: ['PHYSICAL'] },
    { rmEmployeeIds: [1], scEmployeeIds: [2], fromDate: '2026-11-01', toDate: '2026-12-26', meetingModes: ['PHONE'] },
  ]);
  reply(h.requests[0], {
    clientMeetingMonthlyTrend: [{ month: '2026-11', count: 8 }, { month: '2026-12', count: 12 }],
    contactRecency: { clientsMet: 9, clientsNotMet: 4 },
  });
  reply(h.requests[1], { contactRecency: { clientsMet: 6 } });
  reply(h.requests[2], { contactRecency: { clientsMet: 3 } });
  await settle();
  const cycle = h.render().cycles[5];
  assert.deepEqual(cycle, { label: 'Nov–Dec', total: 20, unique: 9, notMet: 4, physicalUnique: 6, phoneUnique: 3 });

  h.render().loadPeriod(4);
  assert.equal(h.requests.length, 6);
  assert.equal(h.requests[3].filter.fromDate, '2026-09-01');
  assert.equal(h.requests[3].filter.toDate, '2026-10-31');
  reply(h.requests[3], {
    clientMeetingMonthlyTrend: [{ month: '2026-09', count: 4 }, { month: '2026-10', count: 6 }],
    contactRecency: { clientsMet: 5, clientsNotMet: 8 },
  });
  reply(h.requests[4], { contactRecency: { clientsMet: 3 } });
  reply(h.requests[5], { contactRecency: { clientsMet: 2 } });
  await settle();
  assert.deepEqual(h.render().cycles[4], { label: 'Sep–Oct', total: 10, unique: 5, notMet: 8, physicalUnique: 3, phoneUnique: 2 });
});

test('loaded contact coverage returns from cache without another request', async () => {
  const h = harness();
  h.render();
  h.effects[0]();
  reply(h.requests[0], {
    clientMeetingMonthlyTrend: [{ month: '2026-11', count: 2 }, { month: '2026-12', count: 5 }],
    contactRecency: { clientsMet: 4, clientsNotMet: 1 },
  });
  reply(h.requests[1], { contactRecency: { clientsMet: 3 } });
  reply(h.requests[2], { contactRecency: { clientsMet: 2 } });
  await settle();

  h.remount();
  const returned = h.render();
  assert.deepEqual(returned.cycles[5], { label: 'Nov–Dec', total: 7, unique: 4, notMet: 1, physicalUnique: 3, phoneUnique: 2 });
  h.effects[0]();
  assert.equal(h.requests.length, 3);
});

test('missing contact coverage aggregates are shown as errors, not false zeroes', async () => {
  const h = harness();
  h.render(1);
  h.effects[0]();
  reply(h.requests[0], { clientMeetingMonthlyTrend: [] });
  reply(h.requests[1], { contactRecency: { clientsMet: 1 } });
  reply(h.requests[2], { contactRecency: { clientsMet: 1 } });
  await settle();
  assert.match(h.render(1).error, /unavailable/);
});

test('contact coverage never reuses all-year counts when the response range does not match', async () => {
  const h = harness();
  h.render();
  h.effects[0]();
  reply(h.requests[0], {
    clientMeetingMonthlyTrend: [{ month: '2026-11', count: 8 }, { month: '2026-12', count: 12 }],
    contactRecency: { fromDate: '2026-01-01', toDate: '2026-12-26', clientsMet: 669, clientsNotMet: 605 },
  });
  reply(h.requests[1], { contactRecency: { fromDate: '2026-01-01', toDate: '2026-12-26', clientsMet: 261 } });
  reply(h.requests[2], { contactRecency: { fromDate: '2026-01-01', toDate: '2026-12-26', clientsMet: 431 } });
  await settle();
  const result = h.render();
  assert.deepEqual(result.cycles[5], { label: 'Nov–Dec', total: 20, unique: null, notMet: null, physicalUnique: null, phoneUnique: null });
  assert.match(result.error, /selected date range/);
});

test('current period accepts launch-date coverage and older periods do not reuse its counts', async () => {
  const h = harness();
  h.render();
  h.effects[0]();
  reply(h.requests[0], {
    clientMeetingMonthlyTrend: [{ month: '2026-11', count: 8 }, { month: '2026-12', count: 12 }],
    contactRecency: { fromDate: '2026-11-04', toDate: '2026-12-26', clientsMet: 669, clientsNotMet: 605 },
  });
  reply(h.requests[1], { contactRecency: { fromDate: '2026-11-04', toDate: '2026-12-26', clientsMet: 261 } });
  reply(h.requests[2], { contactRecency: { fromDate: '2026-11-04', toDate: '2026-12-26', clientsMet: 431 } });
  await settle();
  assert.deepEqual(h.render().cycles[5], { label: 'Nov–Dec', total: 20, unique: 669, notMet: 605, physicalUnique: 261, phoneUnique: 431 });
  assert.equal(h.render().error, null);

  h.render().loadPeriod(4);
  reply(h.requests[3], {
    clientMeetingMonthlyTrend: [{ month: '2026-09', count: 4 }, { month: '2026-10', count: 6 }],
    contactRecency: { clientsMet: 669, clientsNotMet: 605 },
  }, false);
  reply(h.requests[4], { contactRecency: { clientsMet: 261 } }, false);
  reply(h.requests[5], { contactRecency: { clientsMet: 431 } }, false);
  await settle();
  const result = h.render();
  assert.deepEqual(result.cycles[4], { label: 'Sep–Oct', total: 10, unique: null, notMet: null, physicalUnique: null, phoneUnique: null });
  assert.match(result.error, /selected date range/);
});
