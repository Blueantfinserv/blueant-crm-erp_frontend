const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const today = '2026-12-26';
const businessGenerated = {
  ...loadTs('src/screens/dashboard/businessGenerated.ts'),
  businessDateKey: () => today,
};
const members = [
  { employeeId: 1, employeeCode: 'RM1', roleCode: 'RELATIONSHIP_MANAGER' },
  { employeeId: 2, employeeCode: 'SC1', roleCode: 'SALES_COORDINATOR' },
];
const record = (code, meetingCode, businessItems) => ({
  meetingCode,
  meetingDate: today,
  assignedEmployeeCode: code,
  verificationStatus: 'VERIFIED',
  businessGenerated: 'YES',
  clientCode: meetingCode,
  businessItems,
});
const recordsByCode = {
  RM1: [record('RM1', 'RM-M1', [
    { businessType: 'SIP STP Start', amount: 100 },
    { businessType: 'Lumpsum', amount: 200 },
    { businessType: 'Change of Broker', amount: 50 },
    { businessType: 'SIP STP Stop', amount: 20 },
    { businessType: 'Redeem', amount: 10 },
  ])],
  SC1: [record('SC1', 'SC-M1', [
    { businessType: 'SIP STP Start', amount: 50 },
    { businessType: 'Lumpsum', amount: 30 },
    { businessType: 'Change of Broker', amount: 20 },
    { businessType: 'SIP STP Stop', amount: 5 },
    { businessType: 'Redeem', amount: 5 },
  ])],
};
const settle = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const states = [];
  const memoStates = [];
  let cursor = 0;
  let memoCursor = 0;
  let effects = [];
  const cached = new Map();
  const requests = [];
  const scope = (userId, code) => `${userId}:${code}`;
  const { useRmTeamBusinessGenerated } = loadTs('src/screens/salesTeam/useRmTeamBusinessGenerated.ts', {
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useCallback: callback => callback,
      useEffect: effect => effects.push(effect),
      useMemo: (callback, dependencies) => {
        const index = memoCursor++;
        const previous = memoStates[index];
        if (!previous || dependencies.some((value, dependencyIndex) => !Object.is(value, previous.dependencies[dependencyIndex]))) {
          memoStates[index] = { value: callback(), dependencies };
        }
        return memoStates[index].value;
      },
    },
    'react-native': { AppState: { addEventListener: () => ({ remove: () => {} }) } },
    'src/screens/dashboard/businessGenerated.ts': businessGenerated,
    '../../services/SecureStorageService': { SecureStorageService: { getSessionScope: () => 'test-session' } },
    '../../services/ClientHistoryService': { clientHistoryService: { subscribeClientChange: () => () => {} } },
    '../dashboard/useBusinessGenerated': {
      businessGeneratedScope: scope,
      businessGeneratedCache: {
        peek: key => cached.get(key)?.records,
        fresh: (key, date) => cached.get(key)?.date === date && !cached.get(key)?.dirty,
        invalidate: key => { const entry = cached.get(key); if (entry) entry.dirty = true; },
      },
      loadBusinessGeneratedRecords: async (userId, code, date) => {
        requests.push({ userId, code, date });
        const rows = recordsByCode[code] ?? [];
        cached.set(scope(userId, code), { date, records: rows, dirty: false });
        return rows;
      },
    },
  });
  return {
    requests,
    effects: () => effects,
    render: (selectedId, roster = members) => {
      cursor = 0;
      memoCursor = 0;
      effects = [];
      return useRmTeamBusinessGenerated(99, roster, selectedId, true, false, null);
    },
  };
}

test('RM-TL combines each reportee once and derives total, SIP, and business trend from the shared rules', async () => {
  const h = harness();
  assert.equal(h.render().loading, true);
  h.effects()[1]();
  await settle();
  const model = h.render();

  assert.equal(model.ready, true);
  assert.deepEqual(h.requests.map(request => request.code), ['RM1', 'SC1']);
  assert.equal(model.periods.find(period => period.period === 'WTD').amount, 410);
  assert.equal(model.sipMonthlyTrend[11].amount, 125);
  assert.equal(model.monthlyTrend[11].amount, 285);

  const selectedCoordinator = h.render(2);
  assert.equal(selectedCoordinator.ready, true);
  assert.equal(selectedCoordinator.periods.find(period => period.period === 'WTD').amount, 90);
  assert.equal(h.requests.length, 2);
  selectedCoordinator.retry();
  h.render(2);
  h.effects()[1]();
  await settle();
  assert.equal(h.requests.length, 3);
  assert.equal(h.requests[2].code, 'SC1');
});

test('selecting one reportee fetches only that member and missing employee codes are explicit', async () => {
  const h = harness();
  h.render(2);
  h.effects()[1]();
  await settle();
  assert.deepEqual(h.requests.map(request => request.code), ['SC1']);
  assert.equal(h.render(2).periods.find(period => period.period === 'WTD').amount, 90);

  const missingCode = h.render(undefined, [{ employeeId: 3, roleCode: 'RELATIONSHIP_MANAGER' }]);
  assert.match(missingCode.error, /missing a reportee employee code/);
});

test('shared member loader uses the individual verified-business filters, paginates, and caches', async () => {
  const requests = [];
  const { loadBusinessGeneratedRecords } = loadTs('src/screens/dashboard/useBusinessGenerated.ts', {
    react: {},
    'react-native': {},
    '../../api/clientMeeting': {
      clientMeetingApi: {
        searchVerifications: async (criteria, page, size) => {
          requests.push({ criteria, page, size });
          return { content: [{ meetingCode: `M${page}` }], totalPages: 2 };
        },
      },
    },
    '../../services/ClientHistoryService': {
      clientHistoryService: { subscribeAccountChange: () => {}, subscribeClientChange: () => {} },
    },
  });
  const first = await loadBusinessGeneratedRecords(99, 'RM1', today);
  const second = await loadBusinessGeneratedRecords(99, 'RM1', today);

  assert.deepEqual(first, [{ meetingCode: 'M0' }, { meetingCode: 'M1' }]);
  assert.deepEqual(second, first);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests.map(({ criteria, page, size }) => ({ criteria, page, size })), [0, 1].map(page => ({
    criteria: {
      employeeCode: 'RM1',
      verificationStatus: 'VERIFIED',
      businessGenerated: 'YES',
      fromDate: '2026-11-28',
      toDate: today,
    },
    page,
    size: 100,
  })));
});
