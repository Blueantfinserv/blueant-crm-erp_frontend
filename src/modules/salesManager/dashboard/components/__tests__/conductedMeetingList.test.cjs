const { withUiModules } = require('../../../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../conductedMeetingList.ts'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exportedFunctions = {};
new Function('require', 'exports', output)(withUiModules(name => {
  if (name === '../../tasks/taskMappers') {
    return { meetingTitleOrder: title => Number(title.match(/^(\d+)/)?.[1] ?? Number.POSITIVE_INFINITY) };
  }
  throw new Error(`Unexpected dependency: ${name}`);
}), exportedFunctions);

test('monthly unique trend counts each client once and permits the same client in another month', () => {
  const { countUniqueConductedClients, mergeConductedMeetings, filterConductedMeetingsForEmployee } = exportedFunctions;
  const rows = [
    { meetingCode: 'M1', clientCode: 'C1', clientId: 1, meetingDate: '2026-12-01' },
    { meetingCode: 'M2', clientCode: 'C1', clientId: 1, meetingDate: '2026-12-02' },
    { meetingCode: 'M3', clientId: 1, meetingDate: '2026-12-03' },
    { meetingCode: 'M4', clientCode: 'C2', meetingDate: '2026-12-03' },
    { meetingCode: 'M5', clientCode: 'C1', meetingDate: '2026-11-20' },
    { meetingCode: 'FUTURE', clientCode: 'C3', meetingDate: '2026-12-07' },
    { meetingCode: 'UNKNOWN', clientName: 'Same name', meetingDate: '2026-12-03' },
    { meetingCode: 'OTHER', clientCode: 'C4', meetingDate: '2026-12-03', assignedEmployeeCode: 'OTHER' },
    { meetingCode: 'NOT-DONE', clientCode: 'C5', meetingDate: '2026-12-03', meetingConducted: 'NOT_CONDUCTED' },
  ].map(row => ({ assignedEmployeeCode: 'RM1', meetingConducted: 'CONDUCTED', ...row }));
  const meetings = filterConductedMeetingsForEmployee(mergeConductedMeetings(rows), 'RM1');
  assert.equal(countUniqueConductedClients(meetings, '2026-12-01', '2026-12-06'), 2);
  assert.equal(countUniqueConductedClients(meetings, '2026-11-01', '2026-11-30'), 1);
  assert.equal(countUniqueConductedClients([], '2026-12-01', '2026-12-06'), 0);
});

test('client meeting buckets count distinct conducted meetings per client', () => {
  const { getClientsByConductedMeetingCount, filterConductedMeetingsForEmployee } = exportedFunctions;
  const records = [
    { clientCode: 'A', meetingCode: 'A1', meetingConducted: 'CONDUCTED', assignedEmployeeCode: 'RM1' },
    { clientCode: 'A', meetingCode: 'A1', meetingConducted: 'CONDUCTED', assignedEmployeeCode: 'RM1' },
    { clientCode: 'A', meetingCode: 'A2', meetingConducted: 'CONDUCTED', assignedEmployeeCode: 'RM1' },
    { clientCode: 'A', meetingCode: 'A3', meetingStatus: 'SCHEDULED', assignedEmployeeCode: 'RM1' },
    { clientCode: 'B', meetingCode: 'B1', meetingConducted: 'CONDUCTED', assignedEmployeeCode: 'RM1' },
    { clientCode: 'B', meetingCode: 'B2', meetingConducted: 'NOT_CONDUCTED', assignedEmployeeCode: 'RM1' },
    { clientCode: 'C', meetingCode: 'C1', meetingConducted: 'CONDUCTED', assignedEmployeeCode: 'RM2' },
  ];
  const scoped = filterConductedMeetingsForEmployee(records, 'RM1');
  assert.deepEqual(getClientsByConductedMeetingCount(scoped, 1).map(row => row.clientCode), ['A', 'B']);
  assert.deepEqual(getClientsByConductedMeetingCount(scoped, 2).map(row => row.clientCode), ['A']);
  assert.equal(getClientsByConductedMeetingCount(scoped, 3).length, 0);
});

test('conducted meetings remain visible regardless of verification status, but scheduled and not conducted are excluded', () => {
  const { mergeConductedMeetings, filterConductedMeetingsForEmployee } = exportedFunctions;
  const scoped = filterConductedMeetingsForEmployee([
    { meetingCode: 'own', employeeCode: 'E1', meetingConducted: 'CONDUCTED' },
    { meetingCode: 'other', employeeCode: 'E2', meetingConducted: 'CONDUCTED' },
  ], 'E1');
  assert.deepEqual(scoped.map(meeting => meeting.meetingCode), ['own']);
  assert.deepEqual(mergeConductedMeetings([
    { meetingCode: 'pending', meetingConducted: 'CONDUCTED', verificationStatus: 'PENDING' },
    { meetingCode: 'not-conducted', meetingConducted: 'NOT_CONDUCTED', meetingStatus: 'COMPLETED' },
    { meetingCode: 'conflict', meetingConducted: 'CONDUCTED', meetingStatus: 'NOT_CONDUCTED' },
    { meetingCode: 'scheduled', meetingStatus: 'SCHEDULED' },
    { meetingCode: 'completed', meetingStatus: 'COMPLETED' },
  ]).map(meeting => meeting.meetingCode), ['pending', 'completed']);
});

test('dashboard summary excludes not-conducted verified meetings: 86 verified records give 78 conducted', () => {
  const dashboard = fs.readFileSync(path.join(__dirname, '../../../../../screens/DashboardScreen.tsx'), 'utf8');
  const declaration = dashboard.match(/const meetingDates = meetingService\.getVerifiedMeetings\(\)[\s\S]*?;/)?.[0];
  assert.ok(declaration, 'Dashboard meeting count calculation must be present');
  const meetings = Array.from({ length: 86 }, (_, index) => ({
    meetingCode: `M${index}`,
    meetingDate: '2026-10-15',
    verificationStatus: 'VERIFIED',
    meetingStatus: 'COMPLETED',
    meetingConducted: index < 78 ? 'CONDUCTED' : 'NOT_CONDUCTED',
  }));
  const dates = new Function('meetingService', 'isConductedMeeting', `${declaration}\nreturn meetingDates;`)(
    { getVerifiedMeetings: () => meetings }, exportedFunctions.isConductedMeeting,
  );
  assert.equal(dates.length, 78);
});

test('duplicate versions merge before eligibility so a later not-conducted correction removes the meeting', () => {
  const { mergeConductedMeetings } = exportedFunctions;
  const result = mergeConductedMeetings(
    [{ meetingCode: 'M1', meetingConducted: 'CONDUCTED', meetingStatus: 'COMPLETED', remarks: 'Earlier result' }],
    [{ meetingCode: 'M1', meetingConducted: 'NOT_CONDUCTED', meetingStatus: 'NOT_CONDUCTED', remarks: 'Corrected result' }],
  );
  assert.deepEqual(result, []);

  const included = mergeConductedMeetings(
    [{ meetingCode: 'M2', meetingConducted: 'CONDUCTED' }],
    [{ meetingCode: 'M2', meetingStatus: 'NOT_CONDUCTED' }],
  );
  assert.deepEqual(included, []);
});

test('client history is employee-scoped before it is merged into the conducted dashboard list', () => {
  const { filterConductedMeetingsForEmployee } = exportedFunctions;
  assert.deepEqual(filterConductedMeetingsForEmployee([
    { meetingCode: 'mine', assignedEmployeeCode: 'E1' },
    { meetingCode: 'other', assignedEmployeeCode: 'E2' },
  ], 'E1').map(meeting => meeting.meetingCode), ['mine']);
});

test('prospect and client history are deduplicated and retain correct client, actual date and remarks', () => {
  const { mergeConductedMeetings, toConductedMeetingListItem, getConductedMeetingPeriod, upsertClientMeetingHistory } = exportedFunctions;
  const client = { clientCode: 'C1', clientName: 'Client name' };
  const cachedHistory = [{ meetingCode: 'M1', meetingStatus: 'COMPLETED', meetingDate: '2026-11-18' }];
  const cachedEntries = upsertClientMeetingHistory([], client, cachedHistory);
  assert.equal(cachedEntries[0].history, cachedHistory);
  assert.equal(upsertClientMeetingHistory(cachedEntries, client, [{ meetingCode: 'M2' }]).length, 1);
  const records = mergeConductedMeetings(
    [{ meetingCode: 'M1', leadCode: 'L1', meetingConducted: 'CONDUCTED', meetingDate: '2026-11-18', remarks: 'Prospect remarks' }],
    [{ meetingCode: 'M1', clientCode: 'C1', meetingStatus: 'COMPLETED', meetingDate: '2026-11-18', clientName: 'Client name', meetingRemarks: 'Client remarks' }],
  );
  assert.equal(records.length, 1);
  const period = getConductedMeetingPeriod(records[0].meetingDate, new Date(2026, 10, 20));
  const item = toConductedMeetingListItem(records[0], period, '18 Nov 2026');
  assert.equal(item.primaryText, 'Client name');
  assert.equal(item.dateValue, '2026-11-18');
  assert.equal(item.remarks, 'Prospect remarks');
});

test('Today, This Week and Last Month periods use the meeting date calendar value', () => {
  const { getConductedMeetingPeriod } = exportedFunctions;
  const today = new Date(2026, 10, 20, 15, 30);
  assert.equal(getConductedMeetingPeriod('2026-11-20T09:00:00', today), 'today');
  assert.equal(getConductedMeetingPeriod('2026-11-16', today), 'thisWeek');
  assert.equal(getConductedMeetingPeriod('2026-10-31', today), 'lastMonth');
  assert.equal(getConductedMeetingPeriod('2026-09-30', today), null);
});

test('custom meeting range includes both boundaries and older dates using calendar values', () => {
  const { matchesConductedMeetingDateRange: matches } = exportedFunctions;
  assert.equal(matches('2026-01-10', '2026-01-10', '2026-01-20'), true);
  assert.equal(matches('2026-01-15', '2026-01-10', '2026-01-20'), true);
  assert.equal(matches('2026-01-20T23:30:00-05:00', '2026-01-10', '2026-01-20'), true);
  assert.equal(matches('2026-01-09', '2026-01-10', '2026-01-20'), false);
  assert.equal(matches('2026-01-21', '2026-01-10', '2026-01-20'), false);
  assert.equal(matches('2026-01-15', '2026-01-15', '2026-01-15'), true);
  assert.equal(matches(undefined, '2026-01-10', '2026-01-20'), false);
  assert.equal(matches('2026-01-15', '', '2026-01-20'), false);
  assert.equal(matches('2026-01-15', '2026-01-10', ''), false);
  assert.equal(matches('2026-01-15', '2026-01-20', '2026-01-10'), false);
});

test('meeting-number counts include distinct leads with at least N verified conducted meetings', () => {
  const { getCompletedMeetingCounts, getLeadsByCompletedMeetingCount, getLeadsByCompletedMeetingCounts } = exportedFunctions;
  const records = [
    { meetingCode: 'A1', leadId: 1, meetingDate: '2026-11-01', verificationStatus: 'VERIFIED', meetingConducted: 'CONDUCTED' },
    { meetingCode: 'A1', leadId: 1, meetingDate: '2026-11-01', verificationStatus: 'VERIFIED', meetingConducted: 'CONDUCTED' },
    { meetingCode: 'A2', leadId: 1, meetingDate: '2026-11-02', verificationStatus: 'VERIFIED', meetingStatus: 'COMPLETED' },
    { meetingCode: 'B1', leadId: 2, meetingDate: '2026-11-03', verificationStatus: 'VERIFIED', meetingStatus: 'COMPLETED' },
    { meetingCode: 'C1', leadId: 3, meetingDate: '2026-11-04', verificationStatus: 'PENDING', meetingConducted: 'CONDUCTED' },
    { meetingCode: 'D1', leadId: 4, meetingDate: '2026-11-05', verificationStatus: 'VERIFIED', meetingConducted: 'NOT_CONDUCTED' },
  ];

  assert.deepEqual(getCompletedMeetingCounts(records), [2, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(getLeadsByCompletedMeetingCounts(records).map(meetings => meetings.length), [2, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(getLeadsByCompletedMeetingCount(records, 2).map(meeting => meeting.leadId), [1]);
});

test('a scheduled 8th meeting and unsuccessful visits do not inflate three conducted meetings', () => {
  const records = Array.from({ length: 8 }, (_, index) => ({
    meetingCode: `MANISH-${index}`, leadId: 42, verificationStatus: 'VERIFIED',
    meetingTitle: index === 7 ? '8th Meeting' : '3rd Meeting',
    meetingStatus: index === 7 ? 'SCHEDULED' : 'COMPLETED',
    meetingConducted: index < 3 ? 'CONDUCTED' : index < 7 ? 'NOT_CONDUCTED' : undefined,
  }));
  assert.deepEqual(exportedFunctions.getCompletedMeetingCounts(records), [1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(exportedFunctions.getLeadsByCompletedMeetingCount(records, 3)[0].leadId, 42);
  assert.equal(exportedFunctions.getLeadsByCompletedMeetingCount(records, 7).length, 0);
});

test('legacy scheduled meeting helper counts distinct leads', () => {
  const { getCompletedMeetingCountsFromScheduledMeetings, getLeadsByNextScheduledMeetingNumber } = exportedFunctions;
  const leads = Array.from({ length: 21 }, (_, index) => ({
    leadId: index + 1,
    leadCode: `L${index + 1}`,
    mobileNumber: String(index + 1).padStart(3, '0'),
  }));
  const actionableMeetings = leads.map((lead, index) => ({
    meetingCode: `${lead.leadCode}-M2`,
    ...lead,
    meetingNumber: 1,
    meetingTitle: '2nd Meeting',
    meetingStatus: 'SCHEDULED',
    meetingDate: `2026-11-${String(index + 1).padStart(2, '0')}`,
  }));
  actionableMeetings.push({
    meetingCode: 'L22-M3',
    leadId: 22,
    leadCode: 'L22',
    mobileNumber: '022',
    meetingNumber: 2,
    meetingTitle: '3rd Meeting',
    meetingStatus: 'SCHEDULED',
    meetingDate: '2026-11-22',
  });

  assert.deepEqual(getCompletedMeetingCountsFromScheduledMeetings(actionableMeetings, leads).slice(0, 4), [21, 1, 0, 0]);
  assert.deepEqual(getLeadsByNextScheduledMeetingNumber(actionableMeetings, leads, 1).map(meeting => meeting.leadId), leads.map(lead => lead.leadId));
});

test('custom date retains older conducted records and filters without reloading the shared dashboard sources', () => {
  const source = fs.readFileSync(path.join(__dirname, '../DashboardListScreen.tsx'), 'utf8');
  assert.doesNotMatch(source, /if \(!period \|\| !meetingDate\)/);
  assert.match(source, /if \(period === 'custom'\) return matchesConductedMeetingDateRange\(item.dateValue, customRange.from, customRange.to\)/);
  assert.match(source, /CustomDateRangeFilter/);
  const picker = fs.readFileSync('src/components/CustomDateRangeFilter.tsx', 'utf8');
  assert.match(picker, /onChange\(draftRange\); setCalendarOpen\(false\)/);
  assert.match(picker, /disabled=\{!draftRange.from \|\| !draftRange.to \|\| draftRange.from > draftRange.to\}/);
  assert.match(source, /\}, \[employeeCode, includeClientMeetings, isLiveList, isMeetingStatusList, list.id, meetingNumber, meetingCountMode, meetingStatusCategory, showRemovedLeads, userId\]\)/);
});

test('meeting-number graphs and lists use active-prospect history instead of scheduled badges', () => {
  const source = fs.readFileSync(path.join(__dirname, '../DashboardListScreen.tsx'), 'utf8');
  assert.match(source, /\.\.\.meetingService.getPendingVerificationMeetings\(\)/);
  assert.match(source, /\.\.\.meetingService.getVerifiedMeetings\(\)/);
  assert.match(source, /\.\.\.meetingService.getConductedMeetingSource\(\)/);
  assert.match(source, /mergeConductedMeetings\(prospectMeetings, clientMeetings\)/);
  assert.match(source, /filterConductedMeetingsForEmployee\([\s\S]*flatMap\(\(\{ history \}\) => history\)[\s\S]*employeeCode/);
  assert.match(source, /list\.id === 'meeting-number-list'[\s\S]*?const verifiedMeetings = meetingService\.getVerifiedMeetings\(\)[\s\S]*?getLeadsByCompletedMeetingCount\(filterActiveProspectMeetings\(verifiedMeetings, leads\), meetingNumber\)/);
  const dashboard = fs.readFileSync(path.resolve('src/screens/DashboardScreen.tsx'), 'utf8');
  assert.match(dashboard, /getCompletedMeetingCounts\(activeGraphMeetings\)/);
  assert.doesNotMatch(dashboard, /getCompletedMeetingCountsFromScheduledMeetings/);
  assert.match(source, /loadClientTaskQueue\(/);
  assert.match(source, /clientHistoryService\.getSnapshot\(code\)\.history/);
  assert.match(source, /onProgress:\s*\(progress\)/);
  assert.match(source, /getConductedMeetingSource\(\)/);
});

test('dashboard list headings are compact and omit helper lines', () => {
  const source = fs.readFileSync(path.join(__dirname, '../DashboardListScreen.tsx'), 'utf8');
  assert.doesNotMatch(source, /PERSONAL ACTIVITY|Activity assigned to|Leads with Meeting/);
  assert.match(source, /compactTitle: \{ fontSize: fontTokens\.bodyMedium, lineHeight: 18/);
});

test('SM conducted list includes verified history absent from the queue without accessing client history', async () => {
  const screenSource = fs.readFileSync(path.join(__dirname, '../DashboardListScreen.tsx'), 'utf8');
  const compiled = ts.transpileModule(screenSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const effects = [];
  const published = [];
  let historyCalls = 0;
  const date = new Date();
  const meetingDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const state = { leads: [], error: null, isLoading: false, timestamp: 'loaded' };
  const service = { getState: () => state, subscribe: () => () => {} };
  const mocks = {
    react: {
      useEffect: effect => effects.push(effect),
      useMemo: fn => fn(),
      useRef: current => ({ current }),
      useState: initial => [initial, value => published.push(value)],
    },
    'react/jsx-runtime': { jsx: () => null, jsxs: () => null },
    'react-native': { StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width: 1200 }) },
    'react-native-paper': {},
    '../../../../theme/theme': { theme: { colors: {}, spacing: {}, radius: {}, shadow: {} } },
    '../../../../components/CustomDateRangeFilter': {},
    '../../../../services/LeadSearchService': { leadSearchService: service },
    '../../../../services/ClientCreatedService': { clientCreatedService: service },
    '../../../../services/MeetingService': { meetingService: {
      ...service,
      getConductedMeetingSource: () => [{ meetingCode: 'M2', employeeCode: 'SM1', meetingDate, meetingConducted: 'CONDUCTED' }],
      getPendingVerificationMeetings: () => [],
      getVerifiedMeetings: () => [
        { meetingCode: 'M1', employeeCode: 'SM1', meetingDate, meetingStatus: 'COMPLETED' },
        { meetingCode: 'M2', employeeCode: 'SM1', meetingDate, meetingConducted: 'CONDUCTED' },
        { meetingCode: 'OTHER', employeeCode: 'SM2', meetingDate, meetingStatus: 'COMPLETED' },
      ],
    } },
    '../../../../services/ClientHistoryService': { clientHistoryService: {
      captureScope: () => { historyCalls++; throw new Error('Client history account is unavailable.'); },
      subscribeInvalidatedHistory: () => { historyCalls++; return () => {}; },
    } },
    '../../tasks/clientTaskData': {
      getCachedClientTaskClients: () => { historyCalls++; return []; },
      loadClientTaskQueue: async () => { historyCalls++; throw new Error('Client history account is unavailable.'); },
    },
    './conductedMeetingList': exportedFunctions,
    './clientConversionDate': {},
    './meetingProspectHighlight': { createMeetingProspectHighlighter: () => () => undefined },
    '../../tasks/taskMeetingSelectors': {},
    '../../tasks/taskMappers': { mapMeetingToSalesTask: meeting => ({ taskKind: 'MEETING', leadId: meeting.leadId }) },
    '../meetingTrends': { buildMeetingStatusLeadGroups: () => null },
    '../meetingStatusListUtils': {
      filterMeetingStatusListItems: items => items,
      paginateMeetingStatusListItems: items => ({ items, currentPage: 0, totalPages: 1 }),
    },
  };
  const screen = {};
  new Function('require', 'exports', compiled)(withUiModules(name => {
    assert.ok(name in mocks, `Unexpected dependency: ${name}`);
    return mocks[name];
  }), screen);
  screen.DashboardListScreen({ list: { id: 'meeting-done-list', items: [] }, userName: 'SM', employeeCode: 'SM1' });
  const cleanups = effects.map(effect => effect()).filter(cleanup => typeof cleanup === 'function');
  await new Promise(resolve => setTimeout(resolve, 0));
  cleanups.forEach(cleanup => cleanup());
  assert.equal(historyCalls, 0);
  assert.ok(published.some(value => Array.isArray(value) && value.some(item => item.id === 'M1')));
  const rows = published.find(value => Array.isArray(value) && value.some(item => item.id === 'M1'));
  assert.deepEqual(rows.map(item => item.id), ['M1', 'M2']);
  assert.ok(!published.includes('Client history account is unavailable.'));
});

 test('five meetings include the same client in bars one through five, once per bar', () => {
  const records = Array.from({ length: 5 }, (_, index) => ({
    meetingCode: `FIVE-${index}`, leadId: 5, clientCode: 'FIVE',
    verificationStatus: 'VERIFIED', meetingConducted: 'CONDUCTED',
    meetingDate: `2026-12-0${index + 1}`,
  }));
  records.push(records[0]);
  assert.deepEqual(exportedFunctions.getCompletedMeetingCounts(records), [1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
  for (let number = 1; number <= 6; number++) {
    const expected = number <= 5 ? ['FIVE'] : [];
    assert.deepEqual(exportedFunctions.getLeadsByCompletedMeetingCount(records, number).map(row => row.clientCode), expected);
    assert.deepEqual(exportedFunctions.getClientsByConductedMeetingCount(records, number).map(row => row.clientCode), expected);
  }
  assert.deepEqual(exportedFunctions.getLeadsByCompletedMeetingCount(records, 0), []);
  assert.deepEqual(exportedFunctions.getClientsByConductedMeetingCount(records, 0), []);
});
