// Run: node --test src/screens/salesCoordinator/__tests__/coordinatorLogic.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

test('verified client cards preserve supplied lead status while sparse statuses remain unknown', async () => {
 const data=createLoader({'/clientMeeting':{clientMeetingApi:{}},'/meeting':{meetingApi:{}},'/lead':{leadApi:{}},'/leadSearch':{leadSearchApi:{}}})('coordinatorData');
 const rows=await data.loadVerifiedClientSearchRecords([
  {meetingCode:'C1',leadStatus:'WORK_IN_PROGRESS',verificationStatus:'VERIFIED'},
  {meetingCode:'C2',verificationStatus:'VERIFIED'},
 ]);
 assert.equal(rows[0].leadStatus,'WORK_IN_PROGRESS');
 assert.equal(rows[1].leadStatus,undefined);
});

test('Verified Details fetches only the selected meeting and shows detail nextPlanDate without changing list or PC answers', async () => {
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {} }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const selected = { isClientMeeting: true, meetingCode: 'BA-CLM-2026-000164', clientCode: 'BA-CL-2026-004220', clientId: 4295,
    clientName: 'NAVNEET VERMA', nextMeetingDate: null, nextFollowupDate: null, verificationStatus: 'VERIFIED',
    verificationRemarks: 'PC note', blueantAppUsed: 'YES', businessGenerated: 'NO' };
  const before = structuredClone(selected), requests = [], controller = new AbortController();
  const popup = await data.hydrateCoordinatorClientMeeting(selected, controller.signal, {
    getMeeting: async (code, signal, revision) => { requests.push(['meeting', code]); assert.equal(signal, controller.signal); assert.equal(revision, undefined);
      return { meetingCode: code, clientCode: selected.clientCode, clientId: 4295, clientName: 'NAVNEET VERMA',
        nextPlanDate: '2027-01-04', meetingDate: '2026-11-04', meetingMode: 'PHONE', residentialAddress: 'J-191 PATEL NAGAR',
        currentCity: 'New Ghaziabad', remarks: 'Normal discussion about Portfolio.' }; },
    getProfile: async code => { requests.push(['profile', code]); return { clientCode: code, email: 'client@example.test' }; },
  }, 'verified-popup');
  assert.deepEqual(requests, [['meeting', selected.meetingCode], ['profile', selected.clientCode]]);
  assert.equal(popup.nextMeetingDate, '2027-01-04'); assert.equal(popup.residentialAddress, 'J-191 PATEL NAGAR');
  assert.equal(popup.meetingRemarks, 'Normal discussion about Portfolio.'); assert.equal(popup.verificationRemarks, 'PC note');
  assert.equal(popup.blueantAppUsed, 'YES'); assert.equal(popup.businessGenerated, 'NO');
  assert.deepEqual(selected, before); assert.equal(selected.nextMeetingDate, null);
});

test('Verified Details rejects mismatched client identity and cancelled requests', async () => {
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {} }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const selected = { isClientMeeting: true, meetingCode: 'M', clientCode: 'C', clientId: 1 };
  const reads = { getMeeting: async () => ({ meetingCode: 'M', clientCode: 'C', clientId: 2 }), getProfile: async () => { throw Error('Unexpected profile'); } };
  await assert.rejects(data.hydrateCoordinatorClientMeeting(selected, undefined, reads, 'verified-popup'), /Client identity mismatch/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(data.hydrateCoordinatorClientMeeting(selected, controller.signal, reads, 'verified-popup'), { name: 'AbortError' });
});

test('null follow-up clears stale detail dates while absent and non-null values retain their distinct meanings', async () => {
  const detail = { meetingCode: 'M', clientCode: 'C', clientName: 'Alice', nextPlanDate: '2026-12-31' };
  const load = createLoader({ '/clientMeeting': { clientMeetingApi: { getMeeting: async () => detail } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } });
  const data = load('coordinatorData'), filters = load('coordinatorFilters'), exporter = load('verifiedMeetingExport');
  for (const [supplied, expected] of [[{ nextFollowupDate: null }, null], [{}, '2026-12-31'], [{ nextFollowupDate: '2027-01-05' }, '2027-01-05']]) {
    const [record] = await data.loadClientMeetings(async () => ({ content: [{ meetingCode: 'M', clientCode: 'C', clientName: 'Alice', ...supplied }] }), { markVerified: true, fullProfiles: false });
    assert.equal(record.nextMeetingDate, expected);
    if ('nextFollowupDate' in supplied) assert.equal(record.nextFollowupDate, supplied.nextFollowupDate);
    assert.equal(exporter.verifiedMeetingExportRows([record])[0][4], expected ?? '');
    assert.equal(filters.filterMeetingRecords([record], { nextMeetingDate: '2026-12-31' }).length, expected === '2026-12-31' ? 1 : 0);
    const popup = await data.hydrateCoordinatorClientMeeting(record, undefined, { getMeeting: async () => detail, getProfile: async () => ({ clientCode: 'C' }) });
    assert.equal(popup.nextMeetingDate, expected);
  }
});

test('complete export rows do not fetch popup-only information', async () => {
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {} }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const record = { isClientMeeting: true, meetingCode: 'M', panNumber: 'ABCDE1234F', clientCode: 'C', clientName: 'Alice',
    employeeName: 'Employee', meetingDate: '2026-11-20', nextMeetingDate: null, meetingRemarks: 'Original', verificationRemarks: 'PC',
    residentialAddress: null, currentCity: null, meetingMode: 'PHONE', businessGenerated: 'NO', businessItems: [] };
  const reads = { getMeeting: async () => { throw Error('Unexpected detail'); }, getProfile: async () => { throw Error('Unexpected profile'); } };
  assert.equal(await data.hydrateCoordinatorClientMeeting(record, undefined, reads, 'export'), record);
});

test('expanded verification aliases render without details or profiles and retain stable identity, role and PC answers', async () => {
  let details = 0, profiles = 0;
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {
    getMeeting: async () => { details++; throw Error('Unexpected detail'); },
    getProfile: async () => { profiles++; throw Error('Unexpected profile'); },
  } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const entry = { meetingCode: 'M', clientId: 42, clientCode: 'C42', clientName: 'Alice', clientMobileNumber: '9999999999',
    assignedEmployeeCode: 'E1', assignedEmployeeName: 'Employee', employeeRole: 'SC', clientMeetingStatus: 'COMPLETED',
    meetingDate: '2026-11-20', nextFollowupDate: '2026-12-01', meetingConducted: 'CONDUCTED', aloneWith: 'SELF',
    meetingMode: 'PHONE', blueantAppUsed: 'YES', businessGenerated: 'YES', businessItems: [{ businessType: 'KYC', amount: 0 }], remarks: 'PC note' };
  const [record] = await data.loadClientMeetings(async () => ({ content: [entry] }), { markVerified: true, fullProfiles: false });
  assert.equal(details, 0); assert.equal(profiles, 0);
  assert.equal(record.clientId, 42); assert.equal(record.mobileNumber, entry.clientMobileNumber);
  assert.equal(record.meetingStatus, 'COMPLETED'); assert.equal(record.employeeRole, 'SC');
  assert.equal(record.nextFollowupDate, entry.nextFollowupDate); assert.equal(record.nextMeetingDate, entry.nextFollowupDate);
  assert.equal(record.verificationRemarks, 'PC note'); assert.equal(record.businessItems[0].amount, 0);
});

test('verified filter results use complete list summaries without fetching unrelated meeting details', async () => {
  let detailReads = 0;
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {
    getMeeting: async () => { detailReads++; throw Error('Complete filter summaries must not load details'); },
  } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const [record] = await data.loadVerifiedClientSearchRecords([{
    meetingCode: 'M1', clientId: 1, clientCode: 'C1', clientName: 'Alice', assignedEmployeeCode: 'E1',
    assignedEmployeeName: 'Ari', employeeRole: 'RM', meetingDate: '2026-11-20', nextPlanDate: null,
    meetingConducted: 'CONDUCTED', aloneWith: 'SELF',
  }]);
  assert.equal(detailReads, 0);
  assert.equal(record.meetingTitle, 'Client Meeting');
  assert.equal(record.employeeName, 'Ari');
  assert.equal(record.meetingDate, '2026-11-20');
  assert.equal(record.meetingConducted, 'CONDUCTED');
});

test('verified filter results leave absent fields unknown without fetching any meeting detail', async () => {
  let detailReads = 0;
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {
    getMeeting: async () => {
      detailReads++;
      return {
        meetingCode: 'M2', clientId: 2, clientCode: 'C2', clientName: 'Bea', assignedEmployeeCode: 'E2',
        assignedEmployeeName: 'Eva', employeeRole: 'SC', meetingDate: '2026-11-21', nextPlanDate: null,
        meetingConducted: 'NOT_CONDUCTED', aloneWith: 'SOMEONE', meetingMode: 'PHONE',
      };
    },
  } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const [record] = await data.loadVerifiedClientSearchRecords([{
    meetingCode: 'M2', clientId: 2, clientCode: 'C2', clientName: 'Bea', assignedEmployeeCode: 'E2',
    assignedEmployeeName: 'Eva', employeeRole: 'SC', nextPlanDate: null, meetingConducted: 'NOT_CONDUCTED', aloneWith: 'SOMEONE',
  }]);
  assert.equal(detailReads, 0);
  assert.equal(record.meetingDate, undefined);
  assert.equal(record.nextMeetingDate, null);
  assert.equal(record.meetingConducted, 'NOT_CONDUCTED');
});

// Load TypeScript helpers with isolated backend/storage doubles; no live requests.
function createLoader(doubles = {}) {
  doubles = { '/meeting': { meetingApi: {} }, ...doubles };
  const cache = new Map();
  const load = filename => {
    filename = path.resolve(filename);
    if (cache.has(filename)) return cache.get(filename);
    const exported = {};
    cache.set(filename, exported);
    const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const imports = name => {
      for (const [suffix, value] of Object.entries(doubles)) if (name.endsWith(suffix)) return value;
      if (!name.startsWith('.')) return require(name);
      return load(path.resolve(path.dirname(filename), name + '.ts'));
    };
    new Function('require', 'exports', source)(imports, exported);
    return exported;
  };
  return name => load(path.join(__dirname, '..', name + '.ts'));
}
const pure = createLoader();
const utils = pure('coordinatorUtils');
const forms = pure('coordinatorForms');
const filters = pure('coordinatorFilters');
const coordinatorConstants = pure('coordinatorConstants');

test('conducted filter matches exact status and supports multiple choices', () => {
  const rows = [{ meetingCode: 'yes', meetingConducted: 'CONDUCTED' }, { meetingCode: 'no', meetingConducted: 'NOT_CONDUCTED' }];
  assert.deepEqual(filters.filterMeetingRecords(rows, { meetingConducted: 'CONDUCTED' }).map(r => r.meetingCode), ['yes']);
  assert.equal(filters.filterMeetingRecords(rows, { meetingConducted: 'CONDUCTED|NOT_CONDUCTED' }).length, 2);
});
test('verified Joined filter offers Self and Someone and matches legacy Someone values', () => {
  const rows = [
    { meetingCode: 'self', aloneWith: 'SELF' },
    { meetingCode: 'someone', aloneWith: 'SOMEONE' },
    { meetingCode: 'someone-else', meetingWith: 'SOMEONE_ELSE' },
    { meetingCode: 'with-someone', meetingWith: 'WITH_SOMEONE' },
  ];
  assert.deepEqual(coordinatorConstants.VERIFIED_FILTER_OPTIONS.aloneWith, ['Self', 'Someone']);
  assert.deepEqual(filters.filterMeetingRecords(rows, { aloneWith: 'Self' }).map(row => row.meetingCode), ['self']);
  assert.deepEqual(filters.filterMeetingRecords(rows, { aloneWith: 'Someone' }).map(row => row.meetingCode), ['someone', 'someone-else', 'with-someone']);
});
test('date range, employee name and role filters keep existing boundaries', () => {
  const rows = [{ meetingCode: 'a', meetingDate: '2026-10-01', employeeName: 'Rajat Gupta', employeeRole: 'SALES_MANAGER' },
    { meetingCode: 'b', meetingDate: '2026-10-31', employeeName: 'Divya', employeeCode: 'DV0101' },
    { meetingCode: 'c', meetingDate: '2026-11-01' }];
  assert.equal(filters.filterMeetingRecords(rows, { meetingDate: 'range:2026-10-01,2026-10-31' }).length, 2);
  assert.equal(filters.filterMeetingRecords(rows, { employeeName: 'Rajat' })[0].meetingCode, 'a');
  assert.equal(filters.filterMeetingRecords(rows, { employeeRole: 'SC' })[0].meetingCode, 'b');
  assert.equal(utils.matchesAssignedDate(undefined, { from: '', to: '' }), true);
  assert.equal(utils.matchesAssignedDate(undefined, { from: '2026-10-01', to: '' }), false);
});
test('employee role and verification field rules retain fallbacks', () => {
  assert.equal(utils.employeeRole('relationship-manager'), 'RM');
  assert.equal(utils.employeeRole(undefined, 'DV0101'), 'SC');
  assert.equal(utils.employeeRole(undefined, 'AP0101'), 'RM');
  assert.equal(utils.isVerificationFieldVisible('personName', 'SELF'), false);
  assert.equal(utils.isVerificationFieldVisible('personName', 'with someone'), true);
  assert.equal(utils.isNotConductedMeeting({ meetingStatus: 'NOT_CONDUCTED' }), true);
});
test('Assigned To displays the directory full name before abbreviated meeting names', () => {
  const namesByCode = new Map([['SM1', 'Abhishek Singh'], ['RM1', 'Rajnish Kumar']]);
  assert.equal(utils.assignedEmployeeDisplayName({ employeeCode: ' sm1 ', employeeName: 'Abhishek' }, namesByCode), 'Abhishek Singh');
  assert.equal(utils.assignedEmployeeDisplayName({ employeeCode: 'RM1', assignedEmployeeName: 'Rajnish' }, namesByCode), 'Rajnish Kumar');
  assert.equal(utils.assignedEmployeeDisplayName({ assignedEmployeeFullName: 'Harsh Kashyap', employeeName: 'Harsh' }, namesByCode), 'Harsh Kashyap');
  assert.equal(utils.assignedEmployeeDisplayName({ employeeCode: 'UNKNOWN', assignedEmployeeName: 'Aditya', employeeName: 'Aditya Goswami' }, namesByCode), 'Aditya Goswami');
});
test('meeting filter options contain only displayed values present in their column', () => {
  const namesByCode = new Map([['SM1', 'Abhishek Singh'], ['SM2', 'Aditya Goswami'], ['SM3', 'Harsh Kashyap']]);
  const rows = [
    { employeeCode: 'SM1', employeeName: 'Abhishek', meetingTitle: 'Intro Meeting', employeeRole: 'SALES_MANAGER' },
    { employeeCode: 'SM2', employeeName: 'Aditya', meetingType: 'FOLLOW_UP', employeeRole: 'SALES_COORDINATOR' },
  ];
  assert.deepEqual(utils.meetingFilterOptionValues(rows, 'employeeName', namesByCode), ['Abhishek Singh', 'Aditya Goswami']);
  assert.deepEqual(utils.meetingFilterOptionValues(rows, 'meetingTitle'), ['FOLLOW_UP', 'Intro Meeting']);
  assert.deepEqual(utils.meetingFilterOptionValues(rows, 'employeeRole'), ['SC', 'SM']);
});
test('verification forms keep PC remarks separate and calculate investments', () => {
  const form = forms.emptyClientVerificationForm({ meetingDate: '2026-10-20', meetingTime: { hour: 9, minute: 30 }, remarks: 'RM remark', nextMeetingDate: '2026-11-02', aloneWith: 'SOMEONE' });
  assert.equal(form.remarks, '');
  assert.equal(form.meetingTime, '09:30:00');
  assert.equal(form.nextFollowupDate, '2026-11-02');
  assert.equal(form.aloneWith, 'SOMEONE');
  form.businessGenerated = 'YES';
  form.businessItems = [{ businessType: 'SIP', amount: '1000' }, { businessType: 'LUMP_SUM', amount: '2000' }];
  assert.equal(forms.clientInvestmentTotal(form), 3000);
  assert.deepEqual(forms.clientBusinessTypes(form), ['SIP', 'LUMP_SUM']);
  for (const invalid of ['', '-1', 'Infinity', 'abc']) assert.equal(utils.isValidAmount(invalid), false);
  assert.equal(utils.isValidAmount('0'), true);
});
test('verified meeting storage merges without erasing profile fields', async () => {
  const saved = new Map();
  const load = createLoader({ '/SecureStorageService': { SecureStorageService: {
    getPersistentItem: async key => saved.get(key) ?? null,
    getUserData: async () => ({ id: 1, employeeId: 'PC1' }), getToken: async () => 'token', getSessionScope: () => 'login-1',
    setPersistentItem: async (key, value) => saved.set(key, value),
  } } });
  const storage = load('verifiedMeetingStorage');
  const merged = storage.mergeVerifiedMeetings([{ meetingCode: 'M1', clientName: 'Alice', mobileNumber: '1234', isClientMeeting: true }], [{ meetingCode: 'M1', clientName: '', mobileNumber: undefined, verifiedBy: 'PC1' }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].clientName, 'Alice');
  assert.equal(merged[0].mobileNumber, '1234');
  assert.equal(merged[0].verifiedBy, 'PC1');
  assert.deepEqual(storage.parseStoredVerifiedClientMeetings('broken json'), []);
  await storage.saveStoredVerifiedClientMeetings(merged, 'PC1');
  assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('PC1'), merged);
});
test('client loading reports completed pages and request stages and tolerates optional profile failure', async () => {
  const requested = [];
  const pages = [];
  const progress = [];
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {
    getMeeting: async code => { requested.push(code); return { meetingCode: code, clientCode: 'C1', meetingDate: '2026-10-20', assignedEmployeeCode: 'DV0101' }; },
    getProfile: async () => { throw Error('profile unavailable'); },
  } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const result = await data.loadClientMeetings(async (page = 0) => {
    pages.push(page);
    return page === 0 ? { totalPages: 2, content: [{ meetingCode: ' M1 ', verificationStatus: 'PENDING' }, { meetingCode: 'M2', verificationStatus: 'VERIFIED' }] } : { content: [{ meetingCode: 'M3' }] };
  }, { pendingOnly: true }, value => progress.push(value));
  assert.deepEqual(pages, [0, 1]);
  assert.deepEqual(requested, ['M1', 'M3']);
  assert.equal(result.length, 2);
  assert.equal(result[0].employeeRole, 'SALES_COORDINATOR');
  assert.equal(result[0].isClientMeeting, true);
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((value, index) => index === 0 || value >= progress[index - 1]));
  const verified = await data.loadClientMeetings(async () => ({ content: [{ meetingCode: 'M4', verifiedBy: 'PC1', verifiedAt: '2026-11-03T12:00:00' }] }), { markVerified: true });
  assert.equal(verified[0].verificationStatus, 'VERIFIED');
  assert.equal(verified[0].verifiedBy, 'PC1');
  assert.equal(verified[0].meetingVerificationDate, '2026-11-03T12:00:00');
  assert.equal(filters.filterMeetingRecords(verified, { verifiedBy: 'PC1' }).length, 1);
});
test('empty client results complete all required loading stages', async () => {
  const progress = [];
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {} }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const result = await data.loadClientMeetings(async () => ({ totalPages: 1, content: [] }), {}, value => progress.push(value));
  assert.deepEqual(result, []);
  assert.equal(progress.at(-1), 1);
});
test('parallel client detail requests only complete their stage after the slow request resolves', async () => {
  const progress = [];
  let releaseSlowRequest;
  const slowRequest = new Promise(resolve => { releaseSlowRequest = resolve; });
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {
    getMeeting: async code => code === 'M1'
      ? { meetingCode: code }
      : slowRequest,
  } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const loading = data.loadClientMeetings(async () => ({ content: [{ meetingCode: 'M1' }, { meetingCode: 'M2' }] }), {}, value => progress.push(value));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(progress.at(-1), 0.5);
  releaseSlowRequest({ meetingCode: 'M2' });
  assert.equal((await loading).length, 2);
  assert.equal(progress.at(-1), 1);
});
test('failed required client meeting detail requests do not report completion', async () => {
  const progress = [];
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: { getMeeting: async () => { throw Error('meeting detail unavailable'); } } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  await assert.rejects(data.loadClientMeetings(async () => ({ content: [{ meetingCode: 'M1' }] }), {}, value => progress.push(value)), /meeting detail unavailable/);
  assert.ok(progress.every(value => value < 1));
});
test('assigned leads retain coordinator ownership and assignment-date precedence', async () => {
  const pages = [];
  const progress = [];
  const data = createLoader({ '/leadSearch': { leadSearchApi: { search: async ({ page }) => {
    pages.push(page);
    return { data: { totalPages: 2, content: page === 0 ? [
      { leadId: 1, assignmentSource: 'SALES_COORDINATOR', assignmentDate: '2026-10-01', assignedAt: '2026-09-01' },
      { leadId: 2, assignmentSource: 'DIRECT' },
    ] : [{ leadId: 3, assignedByCoordinator: true }] } };
  } } }, '/lead': { leadApi: {} }, '/clientMeeting': { clientMeetingApi: {} } })('coordinatorData');
  const result = await data.loadCoordinatorAssignedLeads(value => progress.push(value));
  assert.deepEqual(pages, [0, 1]);
  assert.deepEqual(result.map(r => r.leadId), [1, 3]);
  assert.equal(result[0].assignedAt, '2026-10-01');
  assert.deepEqual(progress, [0.5, 1, 1]);
});
test('failed assigned-lead page requests do not report completion', async () => {
  const progress = [];
  const data = createLoader({ '/leadSearch': { leadSearchApi: { search: async ({ page }) => {
    if (page) throw Error('assigned lead page unavailable');
    return { data: { totalPages: 2, content: [] } };
  } } }, '/lead': { leadApi: {} }, '/clientMeeting': { clientMeetingApi: {} } })('coordinatorData');
  await assert.rejects(data.loadCoordinatorAssignedLeads(value => progress.push(value)), /assigned lead page unavailable/);
  assert.ok(progress.every(value => value < 1));
});
test('CSV escaping and phone masking preserve exported/displayed values', () => {
  const csv = pure('coordinatorExport');
  assert.equal(csv.csvCell('A,"B"'), '"A,""B"""');
  assert.equal(csv.exportNamePart(' Aarti Kumari '), 'Aarti-Kumari');
  assert.equal(utils.maskedMobile('9876543210'), '98******10');
});

test('Amit role migration is consistent for prospect and client meeting labels and filters', () => {
  for (const role of [undefined, 'SM', 'SALES_MANAGER', 'RELATIONSHIP_MANAGER']) {
    assert.equal(utils.employeeRole(role, ' aks0108 '), 'RM');
    const prospect = { employeeRole: role, employeeCode: 'AKS0108' };
    assert.equal(utils.meetingRole(prospect), 'RM');
    assert.equal(filters.filterMeetingRecords([prospect], { employeeRole: 'RM' }).length, 1);
    assert.equal(filters.filterMeetingRecords([prospect], { employeeRole: 'SM' }).length, 0);
  }
  assert.equal(utils.leadRole({ assignedEmployeeRole: 'SALES_MANAGER', assignedEmployeeCode: 'AKS0108' }), 'RM');
  assert.equal(utils.employeeRole('SALES_MANAGER', 'RK1507'), 'SM');
});

test('Divya and Monika remain SC across PC meetings, leads, labels and role filters', () => {
  for (const name of ['Divya Gupta', ' Divya ', 'Monika', 'MONIKA SHARMA']) {
    const meeting = { employeeName: name, employeeRole: 'RELATIONSHIP_MANAGER' };
    assert.equal(utils.meetingRole(meeting), 'SC');
    assert.equal(utils.employeeRoleLabels(meeting).person, 'Sales Coordinator');
    assert.equal(utils.leadRole({ assignedEmployeeName: name, assignedEmployeeRole: 'SALES_MANAGER' }), 'SC');
    assert.equal(filters.filterMeetingRecords([meeting], { employeeRole: 'SC' }).length, 1);
    assert.equal(filters.filterMeetingRecords([meeting], { employeeRole: 'RM' }).length, 0);
  }
  assert.equal(utils.employeeRole('RM', ' dv0101 '), 'SC');
  assert.equal(utils.employeeRole('RM', undefined, 'Avesh parjapti'), 'RM');
});


test('PC client mapping retains profile PAN and distinct original/verification remarks',()=>{
 const data=createLoader({'/clientMeeting':{clientMeetingApi:{}},'/leadSearch':{leadSearchApi:{}},'/lead':{leadApi:{}}})('coordinatorData');
 const record=data.clientMeetingAsCoordinatorRecord({meetingCode:'M1',remarks:'RM note',meetingRemarks:'Original meeting note',verificationRemarks:'PC note'},{panNumber:'ABCDE1234F'});
 assert.equal(record.panNumber,'ABCDE1234F');assert.equal(record.remarks,'RM note');assert.equal(record.meetingRemarks,'Original meeting note');assert.equal(record.verificationRemarks,'PC note');
 assert.equal(data.clientMeetingAsCoordinatorRecord({panNumber:'MEET12345X'},{panNumber:'PROFILEPAN'}).panNumber,'MEET12345X');
 assert.equal(data.clientMeetingAsCoordinatorRecord({panNumber:''},{panNumber:'PROFILEPAN'}).panNumber,'PROFILEPAN');
});

test('verified reload preserves PC remarks from verification page without replacing RM note or fetching extra data',async()=>{
 let details=0,profiles=0;
 const data=createLoader({'/clientMeeting':{clientMeetingApi:{getMeeting:async code=>{details++;return{meetingCode:code,clientCode:'C1',remarks:'RM note'};},getProfile:async()=>{profiles++;return{panNumber:'ABCDE1234F'};}}},'/leadSearch':{leadSearchApi:{}},'/lead':{leadApi:{}}})('coordinatorData');
 for(const entry of [{meetingCode:'M1',verificationRemarks:'PC explicit',remarks:'PC fallback'},{meetingCode:'M1',remarks:'PC fallback'},{meetingCode:'M1',verificationRemarks:'',remarks:'PC fallback'}]){
  const [record]=await data.loadClientMeetings(async()=>({content:[entry]}),{markVerified:true});
  assert.equal(record.verificationRemarks,entry.verificationRemarks||entry.remarks);assert.equal(record.remarks,'RM note');assert.equal(record.panNumber,'ABCDE1234F');
 }
 assert.equal(details,3);assert.equal(profiles,3);
});

test('verified reload retains category-wise PC business amounts and meeting mode',async()=>{
 const businessItems=[{businessType:'SIP',amount:5000},{businessType:'SERVICE_REQUEST',amount:null}];
 const data=createLoader({'/clientMeeting':{clientMeetingApi:{getMeeting:async()=>({meetingCode:'M',clientCode:'C',meetingMode:'PHONE',businessGenerated:'NO',remarks:'Original RM note'}),getProfile:async()=>({panNumber:'ABCDE1234F'})}},'/leadSearch':{leadSearchApi:{}},'/lead':{leadApi:{}}})('coordinatorData');
 const [record]=await data.loadClientMeetings(async()=>({content:[{meetingCode:'M',businessGenerated:'YES',businessItems}]}),{markVerified:true});
 assert.equal(record.meetingMode,'PHONE');assert.equal(record.businessGenerated,'YES');assert.deepEqual(record.businessItems,businessItems);assert.equal(record.remarks,'Original RM note');
});

test('updated coordinator teams include moved staff regardless of historical assigner', () => {
  for (const name of ['Rajat Gupta', 'Rakesh Kumar', 'Atul Kumar', 'Abhishek Singh', 'Garv Kumar']) {
    assert.equal(utils.matchesCoordinatorAssignment('Aarti Kumari', { assignedEmployeeName: name, assignedByEmployeeName: 'Samridhi Saini' }), true);
    assert.equal(utils.matchesCoordinatorAssignment('Samridhi Saini', { assignedEmployeeName: name }), false);
  }
  for (const name of ['Abhijeet Singh', 'Umakant Sharma', 'Sunny Mathur', 'Harsh Pilania', 'Tejprakash Sharma']) {
    assert.equal(utils.matchesCoordinatorAssignment('Samridhi Saini', { assignedEmployeeName: name, assignedByEmployeeName: 'Paulmi Sen' }), true);
    assert.equal(utils.matchesCoordinatorAssignment('Aarti Kumari', { assignedEmployeeName: name }), false);
    assert.equal(utils.matchesCoordinatorAssignment('Paulmi Sen', { assignedEmployeeName: name, assignedByEmployeeName: 'Paulmi Sen' }), false);
  }
  assert.equal(utils.matchesCoordinatorAssignment('Paulmi Sen', { assignedEmployeeName: 'Amit Kumar Singh', assignedByEmployeeName: 'Paulmi Sen' }), true);
  assert.equal(utils.matchesCoordinatorAssignment('', { assignedEmployeeName: 'Someone' }), true);
});

test('new salespeople automatically appear under their backend assignment coordinator without a manual team entry', () => {
  for (const coordinator of ['Aarti Kumari', 'Samridhi Saini', 'New Coordinator']) {
    const lead = { assignedEmployeeName: 'Newly Joined Sales Manager', assignedByEmployeeName: coordinator };
    assert.equal(utils.matchesCoordinatorAssignment(coordinator, lead), true);
    assert.equal(utils.matchesCoordinatorAssignment('Other Coordinator', lead), false);
    assert.equal(utils.matchesCoordinatorAssignment('', lead), true);
  }
  assert.equal(utils.matchesCoordinatorAssignment('Aarti Kumari', { assignedEmployeeName: 'Newly Joined Sales Manager' }), false);
});

test('client loader bounds detail concurrency and deduplicates meetings and profiles', async () => {
  let active = 0, peak = 0, details = 0, profiles = 0;
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: {
    getMeeting: async code => { details++; peak = Math.max(peak, ++active); await new Promise(resolve => setImmediate(resolve)); active--; return { meetingCode: code, clientCode: 'C1' }; },
    getProfile: async () => { profiles++; return { clientCode: 'C1' }; },
  } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  const content = [...Array.from({ length: 10 }, (_, i) => ({ meetingCode: `M${i}` })), { meetingCode: 'M1' }];
  assert.equal((await data.loadClientMeetings(async () => ({ content }))).length, 10);
  assert.equal(details, 10);
  assert.equal(profiles, 1);
  assert.ok(peak <= 3);
});

test('PC verification lists request pending pages of 50 and verified pages of 100, loading every page', async () => {
  const calls = [];
  const page = status => async (index = 0, size) => { calls.push([status, index, size]); return { totalPages: 2, content: [] }; };
  const data = createLoader({ '/clientMeeting': { clientMeetingApi: { getPendingVerification: page('pending'), getVerifiedVerification: page('verified') } }, '/leadSearch': { leadSearchApi: {} }, '/lead': { leadApi: {} } })('coordinatorData');
  await data.loadPendingClientMeetings();
  await data.loadVerifiedClientMeetings();
  assert.deepEqual(calls, [['pending', 0, 50], ['pending', 1, 50], ['verified', 0, 100], ['verified', 1, 100]]);
});

test('verification requires the specified amounts, accepts zero, and does not require service amounts', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../../SalesCoordinatorScreen.tsx'), 'utf8');
  const start = source.indexOf('const verifyClientMeeting = async');
  const end = source.indexOf('    submittingRef.current = true;', start);
  const validation = ts.transpileModule(source.slice(start, end) + "return 'accepted';\n};", { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const constants = pure('coordinatorConstants');
  const required = constants.REQUIRED_CLIENT_BUSINESS_AMOUNTS;
  for (const businessType of required) {
    for (const amount of ['', '-1', 'abc', 'Infinity', '0', '100']) {
      let error;
      const form = { newMeetingDate: '2026-11-25', meetingTime: '10:00:00', blueantAppUsed: 'YES', aloneWith: 'SELF', businessGenerated: 'YES', businessItems: [{ businessType, amount }] };
      const verify = new Function('clientForm', 'isNotConductedMeeting', 'clientBusinessDefinition', 'isValidAmount', 'setSubmitError', 'abortMeetingLoads', validation + '; return verifyClientMeeting;')(form, () => false, constants.clientBusinessDefinition, utils.isValidAmount, value => { error = value; }, () => {});
      const result = await verify({ meetingCode: 'M1' });
      if (['0', '100'].includes(amount)) assert.equal(result, 'accepted', businessType);
      else assert.ok(error?.startsWith('Enter a valid amount'), businessType);
    }
  }
  assert.equal(constants.clientBusinessDefinition('KYC').requiresAmount, false);
  assert.equal(constants.clientBusinessDefinition('Mail ID Update').requiresAmount, false);
  assert.equal(constants.clientBusinessDefinition('SIP_STP_START').requiresAmount, true);
});


test('searched verified meetings retain sales notes and PC answers without fetching individual meeting details', () => {
  const data=createLoader({'/clientMeeting':{clientMeetingApi:{}},'/leadSearch':{leadSearchApi:{}},'/lead':{leadApi:{}}})('coordinatorData');
  const result=data.searchedClientVerificationRecord({meetingCode:'M1',clientCode:'C1',clientName:'Arpit',remarks:'RM note',meetingMode:'PHONE',meetingDate:'2026-11-24'},
    {meetingCode:'M1',remarks:'PC note',blueantAppUsed:'YES',businessItems:[{businessType:'Switch',amount:0}],verifiedBy:'PC1'});
  assert.equal(result.clientCode,'C1'); assert.equal(result.remarks,'RM note'); assert.equal(result.meetingRemarks,'RM note');
  assert.equal(result.verificationRemarks,'PC note'); assert.equal(result.blueantAppUsed,'YES');assert.equal(result.meetingMode,'PHONE');assert.equal(result.businessItems[0].amount,0);
});


test('assigned lead pages run three at a time and retain backend order despite out-of-order completion',async()=>{
 const active=new Map(),calls=[];let peak=0;
 const data=createLoader({'/leadSearch':{leadSearchApi:{search:async({page,size,sortBy,sortDirection})=>{
  calls.push(page);assert.equal(size,100);assert.equal(sortBy,'assignedAt');assert.equal(sortDirection,'DESC');
  if(!page)return{data:{totalPages:6,content:[{leadId:0,assignedByCoordinator:true}]}};
  return new Promise(resolve=>{active.set(page,()=>{active.delete(page);resolve({data:{content:[{leadId:page,assignedByCoordinator:true}]}});});peak=Math.max(peak,active.size);});
 }}},'/lead':{leadApi:{}},'/clientMeeting':{clientMeetingApi:{}}})('coordinatorData');
 const progress=[];const request=data.loadCoordinatorAssignedLeads(value=>progress.push(value));
 await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(calls,[0,1,2,3]);
 active.get(3)();await new Promise(resolve=>setImmediate(resolve));assert.ok(active.has(4));
 active.get(2)();await new Promise(resolve=>setImmediate(resolve));assert.ok(active.has(5));
 active.get(5)();active.get(4)();active.get(1)();
 const result=await request;assert.equal(peak,3);assert.deepEqual(result.map(row=>row.leadId),[0,1,2,3,4,5]);
 assert.equal(new Set(calls).size,6);assert.equal(progress.at(-1),1);assert.ok(progress.every((value,i)=>!i||value>=progress[i-1]));
});

test('assigned lead cancellation stops queued pages without delivering a partial list',async()=>{
 const controller=new AbortController(),releases=[],calls=[];
 const data=createLoader({'/leadSearch':{leadSearchApi:{search:async({page})=>{
 calls.push(page);if(!page)return{data:{totalPages:20,content:[]}};
 return new Promise(resolve=>releases.push(()=>resolve({data:{content:[]}})));
 }}},'/lead':{leadApi:{}},'/clientMeeting':{clientMeetingApi:{}}})('coordinatorData');
 const request=data.loadCoordinatorAssignedLeads(undefined,controller.signal);
 const rejected=assert.rejects(request,{name:'AbortError'});
 await new Promise(resolve=>setImmediate(resolve));controller.abort();releases.forEach(resolve=>resolve());await rejected;
 assert.deepEqual(calls,[0,1,2,3]);
});


test('meeting type filter recognizes client-source rows independently of missing/stale title and matches stages exactly',()=>{
 const filter=createLoader({})('coordinatorFilters').filterMeetingRecords;
 const records=[{meetingCode:'C1',isClientMeeting:true},{meetingCode:'C2',isClientMeeting:true,meetingTitle:'FOLLOW_UP'},
 {meetingCode:'L1',meetingTitle:'1st Meeting'},{meetingCode:'L21',meetingTitle:'21st Meeting'}];
 assert.deepEqual(filter(records,{meetingTitle:'Client Meeting'}).map(row=>row.meetingCode),['C1','C2']);
 assert.deepEqual(filter(records,{meetingTitle:'1st Meeting'}).map(row=>row.meetingCode),['L1']);
 assert.deepEqual(filter(records,{meetingTitle:'Client Meeting|1st Meeting'}).map(row=>row.meetingCode),['C1','C2','L1']);
});
