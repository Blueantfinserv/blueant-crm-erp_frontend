const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const flush = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function dataLoader(api, meetingApi = {}) {
  const cache = new Map();
  function load(file) {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file);
    const exports = {}; cache.set(file, exports);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    new Function('require', 'exports', code)(name => {
      if (name.endsWith('/clientMeeting')) return { clientMeetingApi: api };
      if (name.endsWith('/meeting')) return { meetingApi };
      if (name.endsWith('/lead')) return { leadApi: {} };
      if (name.endsWith('/leadSearch')) return { leadSearchApi: {} };
      return name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name);
    }, exports);
    return exports;
  }
  return load(path.join(__dirname, '../coordinatorData.ts'));
}
const rich = code => ({ meetingCode: code, clientCode: `C${code}`, clientName: `Client ${code}`, assignedEmployeeCode: 'DV0101', assignedEmployeeName: 'Divya', meetingDate: '2026-11-25', nextPlanDate: '2026-12-01', meetingConducted: 'CONDUCTED', aloneWith: 'SELF', meetingMode: 'PHONE', mobileNumber: '1234567890', verificationStatus: 'PENDING', meetingTime: '10:00:00' });

function screenHarness(doubles = {}) {
  const leadNormalizers = {};
  new Function('exports', ts.transpileModule(fs.readFileSync(path.join(__dirname, '../verifiedLeadSearch.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(leadNormalizers);
  const state = {}, ref = current => ({ current });
  const context = {
    normalizeLeadMeetingFields: leadNormalizers.normalizeLeadMeetingFields,
    useCallback: fn => fn, pendingSources: ref({ leads: null, clients: null, partialClients: [] }), mounted: ref(true), pendingRun: ref(null), verifiedRun: ref(null),
    invalidateVerifiedSnapshot() {}, matchesVerifiedMeetingSearch: (record, query) => {
      const normalized = query.trim().toLowerCase(), digits = normalized.replace(/\D/g, '');
      return !normalized || String(record.clientName ?? '').toLowerCase().includes(normalized) || Boolean(digits && String(record.mobileNumber ?? '').replace(/\D/g, '').includes(digits));
    },
    pendingController: ref(null), verifiedController: ref(null), verifiedRequestKey: ref(''), verifiedView: ref({ page: 0, search: '', filters: {} }), pendingRefreshInFlight: ref(false), verifiedRefreshInFlight: ref(false), verifiedRefreshQueued: ref(false),
    loadInFlight: ref(false), activeTabRef: ref('today'), clientMeetingApi: { clearCoordinatorCache() {} }, refreshTaskMeetings: async () => {}, refreshAssignedLeads: async () => {},
    verifiedMeetingsRef: ref([]), submittingRef: ref(false), hasLoaded: ref(false), hasVerifiedData: ref(false), nextRefreshAt: ref(0), nextVerifiedRefreshAt: ref(0),
    SecureStorageService: { getUserData: async () => ({ employeeId: 'PC1' }) }, loadStoredVerifiedClientMeetings: async () => [], saveStoredVerifiedClientMeetings: async () => {},
    mergeVerifiedMeetings: (...groups) => [...new Map(groups.flat().map((row, index) => [row.meetingCode ?? index, row])).values()], commitVerifiedMeetings: value => { state.verified = value; context.verifiedMeetingsRef.current = value; },
    setRefreshError: (tab, value) => { state[`${tab}Error`] = value; },
    ...doubles,
  };
  for (const setter of ['VerifiedSearching', 'VerifiedTotal', 'MobileMeetingPage', 'Loading', 'Refreshing', 'Pending', 'PendingLoading', 'PendingLoadingProgress', 'PendingLoadError', 'Error', 'VerifiedLoading', 'VerifiedLoadingProgress', 'VerifiedLoadError']) context[`set${setter}`] = value => { state[setter] = value; };
  context.verifiedPager = doubles.verifiedPager ?? {
    clear() {},
    getPage: async (page, signal, publish) => {
      let partialLeads = [], partialClients = [];
      const emit = () => { if (partialLeads.length || partialClients.length) publish({ records: [...partialLeads, ...partialClients], total: partialLeads.length + partialClients.length }); };
      const [lead, clients] = await Promise.all([
        context.meetingService.getVerificationMeetings('VERIFIED', signal).then(rows => { partialLeads = rows; emit(); return rows; }),
        context.loadVerifiedClientMeetings(() => {}, signal, rows => { partialClients = rows; emit(); }),
      ]);
      return { records: [...lead, ...clients], total: lead.length + clients.length };
    },
  };
  const source = fs.readFileSync(path.join(__dirname, '../../SalesCoordinatorScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
  const snippet = source.slice(source.indexOf('  const refreshPendingMeetings ='), source.indexOf('  const refreshTaskMeetings ='));
  const loadSnippet = source.slice(source.indexOf('  const load = useCallback'), source.indexOf('  useEffect(() => {\n    mounted.current = true;'));
  const code = ts.transpileModule(snippet + loadSnippet, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const callbacks = new Function('ctx', `with(ctx) { ${code}; return { pending: refreshPendingMeetings, verified: refreshVerifiedMeetings, load }; }`)(context);
  return { ...callbacks, context, state };
}

test('Today completes while verified lead history is still unresolved; concurrent refreshes share one request', async () => {
  const slowVerified = deferred(); let pendingCalls = 0, verifiedCalls = 0;
  const h = screenHarness({ meetingService: { getVerificationMeetings: async status => { if (status === 'VERIFIED') { verifiedCalls++; return slowVerified.promise; } pendingCalls++; return [{ meetingCode: 'lead' }]; } }, loadPendingClientMeetings: async () => [{ meetingCode: 'client' }], loadVerifiedClientMeetings: async () => [] });
  const verified = h.verified(true);
  const today = h.pending(true);
  assert.equal(h.pending(true), today);
  const result = await today;
  assert.equal(result.length, 2); assert.equal(h.state.PendingLoading, false);
  assert.equal(h.state.verified, undefined); assert.equal(pendingCalls, 1); assert.equal(verifiedCalls, 1);
  slowVerified.resolve([{ meetingCode: 'history' }]); await verified;
  assert.equal(h.state.verified[0].meetingCode, 'history');
});

test('aborted requests never commit, and a remounted request does not reuse an aborted run', async () => {
  const late = deferred(); let calls = 0;
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => ++calls === 1 ? late.promise : [] }, loadPendingClientMeetings: async () => [], loadVerifiedClientMeetings: async () => [] });
  const old = h.pending(true);
  h.context.mounted.current = false; h.context.pendingController.current.abort();
  h.context.pendingController.current = null; h.context.pendingRun.current = null;
  h.context.mounted.current = true;
  await h.pending(true); late.resolve([{ meetingCode: 'obsolete' }]); await old;
  assert.deepEqual(h.state.Pending, []); assert.equal(calls, 2);
});

test('independent failures preserve existing records and a successful refresh clears the matching error', async () => {
  let fail = true;
  const h = screenHarness({ meetingService: { getVerificationMeetings: async status => { if (status === 'VERIFIED') throw new Error('History unavailable'); if (fail) throw new Error('Offline'); return []; } }, loadPendingClientMeetings: async () => [], loadVerifiedClientMeetings: async () => [] });
  await h.pending(true); assert.equal(h.state.PendingLoadError, 'Offline');
  fail = false; await h.pending(true); assert.equal(h.state.PendingLoadError, null);
  await h.verified(true); assert.equal(h.state.VerifiedLoadError, 'History unavailable');
  assert.deepEqual(h.state.Pending, []);
});

test('duplicate forced Verified refreshes share the active request and queue only one follow-up', async () => {
  const first = deferred(), second = deferred(); let calls = 0;
  const h = screenHarness({ verifiedPager: { getPage: () => (++calls === 1 ? first.promise : second.promise) } });
  h.context.activeTabRef.current = 'responses';
  const initial = h.verified(true);
  await flush();
  const controller = h.context.verifiedController.current;
  assert.equal(h.verified(true, true), initial);
  assert.equal(h.verified(true, true), initial);
  assert.equal(calls, 1);
  assert.equal(controller.signal.aborted, false);
  first.resolve({ records: [{ meetingCode: 'first' }], total: 1 });
  await initial;
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls, 2);
  const followUp = h.context.verifiedRun.current;
  second.resolve({ records: [{ meetingCode: 'fresh' }], total: 1 });
  await followUp;
  assert.equal(h.state.verified[0].meetingCode, 'fresh');
});

test('date-only Verified filter forwards the date range to server paging',async()=>{
 const filters={meetingDate:'range:2026-11-13,2026-11-13'},requests=[];
 const h=screenHarness({verifiedPager:{clear(){},getPage:async(page,signal,publish,filter)=>{requests.push(filter);return{records:[],total:0};}}});
 h.context.verifiedView.current={page:0,search:'',filters};
 await h.verified(true);
 assert.deepEqual(requests[0].clientFilters,filters);
});

test('manual Sync during an active Verified read queues a fresh backend search instead of retaining its empty result',async()=>{
 const first=deferred();let calls=0,clears=0;
 const h=screenHarness({invalidateVerifiedSnapshot:()=>{clears++;},verifiedPager:{getPage:async()=>{
  calls++;return calls===1?first.promise:{records:[{meetingCode:'BA-CLM-NEW',isClientMeeting:true}],total:1,totalPages:1};
 }}});
 h.context.activeTabRef.current='responses';
 const initial=h.verified(true);await flush();
 const manual=h.load(true);
 assert.equal(h.context.verifiedRefreshQueued.current,true);
 first.resolve({records:[],total:0,totalPages:0});await initial;await manual;
 await new Promise(resolve=>setTimeout(resolve,10));await flush();
 assert.equal(calls,2);assert.ok(clears>=1);assert.equal(h.state.verified[0].meetingCode,'BA-CLM-NEW');
});

test('multi-day Verified filter does not start a full paginated lead search',async()=>{
 const requests=[];
 const h=screenHarness({verifiedPager:{clear(){},getPage:async(page,signal,publish,filter)=>{requests.push(filter);return{records:[],total:0};}}});
 h.context.verifiedView.current={page:0,search:'',filters:{meetingDate:'range:2026-11-01,2026-11-30'}};
 await h.verified(true);
 assert.equal(requests[0].leadQuery,undefined);
});

test('enriched verification pages avoid all meeting detail/profile calls and retain all pages/order/filter fields', async () => {
  const counts = { pendingPages: 0, verifiedPages: 0, details: 0, profiles: 0 };
  const data = dataLoader({
    getPendingVerification: async () => { counts.pendingPages++; return { totalPages: 1, content: [rich('P1'), rich('P2')] }; },
    getVerifiedVerification: async (page = 0) => { counts.verifiedPages++; return { totalPages: 14, content: Array.from({ length: 16 }, (_, i) => ({ ...rich(`V${page * 16 + i}`), verificationStatus: 'VERIFIED', remarks: 'PC note', meetingRemarks: 'RM note' })) }; },
    getMeeting: async () => { counts.details++; throw Error('Unnecessary detail call'); }, getProfile: async () => { counts.profiles++; throw Error('Unnecessary profile call'); },
  });
  const pending = await data.loadPendingClientMeetings();
  assert.deepEqual(counts, { pendingPages: 1, verifiedPages: 0, details: 0, profiles: 0 });
  assert.equal(pending[0].employeeRole, 'SALES_COORDINATOR');
  const verified = await data.loadVerifiedClientMeetings();
  assert.equal(verified.length, 224); assert.equal(verified[223].meetingCode, 'V223');
  assert.equal(verified[0].verificationRemarks, 'PC note'); assert.equal(verified[0].meetingRemarks, 'RM note');
  assert.deepEqual(counts, { pendingPages: 1, verifiedPages: 14, details: 0, profiles: 0 });
});

test('sparse responses still fetch required details/profile and hydrate popup information', async () => {
  let details = 0, profiles = 0;
  const data = dataLoader({ getPendingVerification: async () => ({ content: [{ meetingCode: 'M1' }] }), getMeeting: async () => { details++; return { ...rich('M1'), meetingRemarks: 'Sales note', residentialAddress: 'Address' }; }, getProfile: async () => { profiles++; return { clientCode: 'CM1', email: 'client@example.com', panNumber: 'PAN', speciality: 'Doctor' }; } });
  const [row] = await data.loadPendingClientMeetings();
  assert.equal(details, 1); assert.equal(profiles, 0);
  const hydrated = await data.hydrateCoordinatorClientMeeting(row);
  assert.equal(hydrated.meetingRemarks, 'Sales note'); assert.equal(hydrated.residentialAddress, 'Address');
  assert.equal(hydrated.email, 'client@example.com'); assert.equal(hydrated.panNumber, 'PAN');
});

test('client autofill joins verified answers only to matching client meeting codes without detail calls', async () => {
  let detailCalls = 0;
  const data = dataLoader({ getByClientCode: async () => [{ meetingCode: 'old' }], getVerifiedVerification: async () => ({ content: [{ meetingCode: 'other', blueantAppUsed: 'NO', verificationStatus: 'VERIFIED' }, { meetingCode: 'old', blueantAppUsed: 'YES', verificationStatus: 'VERIFIED' }, { meetingCode: 'old', clientCode: 'WRONG-CLIENT', blueantAppUsed: 'NO', verificationStatus: 'VERIFIED' }] }), getMeeting: async () => { detailCalls++; } });
  const result = await data.loadClientVerificationAutofill({ ...rich('now'), isClientMeeting: true });
  assert.equal(result.length, 1); assert.equal(result[0].blueantAppUsed, 'YES'); assert.equal(result[0].meetingCode, 'old');
  assert.equal(detailCalls, 0);
});

test('lead autofill keeps only verified history and preserves lead identity', async () => {
  const data = dataLoader({}, { getHistory: async () => ({ data: [{ meetingCode: 'prior', verificationStatus: 'VERIFIED' }, { meetingCode: 'rejected', verificationStatus: 'REJECTED' }] }), getMeeting: async () => ({ data: { meetingCode: 'prior', leadId: 7, verificationStatus: 'VERIFIED', ageGroup: 'AGE_36_45' } }) });
  const history = await data.loadLeadVerificationAutofill({ meetingCode: 'now', leadId: 7 });
  assert.equal(history.length, 1); assert.equal(history[0].ageGroup, 'AGE_36_45');
});

test('late lead autofill fills only untouched verification fields', () => {
  const exports = {};
  const file = path.join(__dirname, '../../meetingVerificationForm.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function('require', 'exports', code)(name => {
    if (name.endsWith('/coordinatorUtils')) return { localToday: () => '', timeText: () => '' };
    throw new Error(`Unexpected dependency: ${name}`);
  }, exports);
  const result = exports.mergeMissingMeetingVerificationForm(
    { meetingDate: '', meetingTiming: '', meetingWith: 'SELF', personName: 'User entered', position: '', ageGroup: '', existingSip: '', profession: '', professionDetail: '', bestTimeForMeeting: '' },
    { meetingDate: '2026-11-27', meetingTiming: '10:00:00', meetingWith: 'SOMEONE_ELSE', personName: 'Already set', position: 'RM', ageGroup: 'AGE_36_45', existingSip: '', profession: '', professionDetail: '', bestTimeForMeeting: '' },
  );
  assert.equal(result.meetingDate, '2026-11-27');
  assert.equal(result.meetingWith, 'SELF');
  assert.equal(result.personName, 'User entered');
  assert.equal(result.ageGroup, 'AGE_36_45');
});


test('initial Today route makes only two list GETs for complete pending rows, and Verified fetches only when selected', async () => {
  const calls = [];
  const data = dataLoader({
    getPendingVerification: async () => { calls.push('pending-client-list'); return { content: [rich('P1')] }; },
    getVerifiedVerification: async (page = 0) => { calls.push(`verified-client-list:${page}`); return { totalPages: 14, content: Array.from({ length: 16 }, (_, i) => ({ ...rich(`V${page * 16 + i}`), verificationStatus: 'VERIFIED' })) }; },
    getMeeting: async () => { throw Error('Details must not be fetched for enriched rows'); },
    getProfile: async () => { throw Error('Profiles must not be fetched for enriched rows'); },
  });
  const h = screenHarness({ meetingService: { getVerificationMeetings: async status => { calls.push(`${status}-lead-list`); return []; } }, loadPendingClientMeetings: data.loadPendingClientMeetings, loadVerifiedClientMeetings: data.loadVerifiedClientMeetings });
  await h.load();
  assert.deepEqual(calls, ['PENDING-lead-list', 'pending-client-list']);
  assert.equal(h.state.Pending.length, 1);
  h.context.activeTabRef.current = 'responses'; await h.load();
  assert.equal(h.state.verified.length, 224);
  assert.equal(calls.length, 17);
});


test('server-authoritative refresh never resurrects rejected/deleted stored records', async () => {
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => [] }, loadVerifiedClientMeetings: async () => [], loadStoredVerifiedClientMeetings: async () => [{ meetingCode: 'rejected', isClientMeeting: true }] });
  await h.verified(true);
  assert.deepEqual(h.state.verified, []);
  await h.verified(); assert.deepEqual(h.state.verified, []);
});

test('initial failure remains eligible for the 60-second recovery tick without overlapping requests', async () => {
  let fail = true, calls = 0;
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => { calls++; if (fail) throw Error('Offline'); return []; } }, loadPendingClientMeetings: async () => [] });
  await h.pending(true); assert.equal(h.context.hasLoaded.current, false);
  const source = fs.readFileSync(path.join(__dirname, '../../SalesCoordinatorScreen.tsx'), 'utf8');
  const tick = source.match(/const todayTimer = setInterval\(\(\) => \{ (.*?) \}, 1000\)/)[1];
  const runTick = new Function('ctx', 'with(ctx) {' + tick + '}');
  fail = false; h.context.nextRefreshAt.current = 0;
  runTick({ ...h.context, refreshPendingMeetings: h.pending });
  runTick({ ...h.context, refreshPendingMeetings: h.pending });
  await h.context.pendingRun.current;
  assert.equal(calls, 2); assert.equal(h.context.hasLoaded.current, true); assert.equal(h.state.PendingLoadError, null);
});


test('Verified requests 100 per page and publishes first chunks before a slow later page', async () => {
  const slow = deferred(), requested = [], snapshots = [];
  const data = dataLoader({
    getVerifiedVerification: async (page, size) => { requested.push([page, size]); return page === 0
      ? { totalPages: 2, content: Array.from({ length: 100 }, (_,i) => ({ ...rich('V'+i), verificationStatus: 'VERIFIED' })) }
      : slow.promise; },
    getMeeting: async () => { throw Error('Unnecessary detail request'); }, getProfile: async () => { throw Error('Unnecessary profile request'); },
  });
  const loading = data.loadVerifiedClientMeetings(() => {}, undefined, rows => snapshots.push(rows));
  for (let i = 0; i < 8; i++) await flush();
  assert.deepEqual(requested, [[0,100],[1,100]]);
  assert.equal(snapshots[0].length, 20); assert.equal(snapshots.at(-1).length, 100);
  slow.resolve({ content: [{ ...rich('V100'), verificationStatus: 'VERIFIED' }] });
  const rows = await loading; assert.equal(rows.length, 101); assert.equal(rows.at(-1).meetingCode, 'V100');
});

test('Verified first client chunk renders while the lead dataset is still loading', async () => {
  const lead = deferred();
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => lead.promise },
    loadVerifiedClientMeetings: async (progress, signal, publish) => { publish([{ meetingCode: 'client-first' }]); return [{ meetingCode: 'client-first' }]; } });
  const loading = h.verified(true); await flush();
  assert.equal(h.state.VerifiedLoading, false); assert.equal(h.state.verified[0].meetingCode, 'client-first');
  assert.equal(h.context.hasVerifiedData.current, false, 'partial rows must not be marked as a complete export snapshot');
  lead.resolve([{ meetingCode: 'lead-last' }]); await loading;
  assert.equal(h.state.verified.length, 2); assert.equal(h.context.hasVerifiedData.current, true);
});

test('Verified failed later page keeps partial rows visible and reports an error without declaring completeness', async () => {
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => [] },
    loadVerifiedClientMeetings: async (progress, signal, publish) => { publish([{ meetingCode: 'first' }]); throw Error('Page 2 failed'); } });
  await h.verified(true);
  assert.equal(h.state.verified[0].meetingCode, 'first'); assert.equal(h.state.VerifiedLoadError, null);
  assert.equal(h.state.responsesError, 'Page 2 failed'); assert.equal(h.context.hasVerifiedData.current, false);
});


test('Verified page navigation replaces an obsolete run and never requests all pages', async () => {
  const slow = deferred(), calls = [];
  const h = screenHarness({ verifiedPager: { getPage: async (page, signal) => { calls.push(page); if (page === 0) return slow.promise; return { records: [{ meetingCode: 'PAGE-2' }], total: 300 }; } } });
  const first = h.verified(true); h.context.verifiedView.current = { page: 1, search: '', filters: {} };
  await h.verified(true); slow.resolve({ records: [{ meetingCode: 'OLD' }], total: 300 }); await first;
  assert.deepEqual(calls, [0,1]); assert.equal(h.state.verified[0].meetingCode, 'PAGE-2');
});


test('warm Verified search keeps rows visible instead of showing the full-screen initial loader', async () => {
  const slow = deferred();
  const h = screenHarness({ verifiedPager: { getPage: async () => slow.promise } });
  h.context.hasVerifiedData.current = true;
  h.context.commitVerifiedMeetings([{ meetingCode: 'previous-result' }]);
  h.context.verifiedView.current = { page: 0, search: 'Arpit Jain', filters: {} };
  const request = h.verified(true);
  assert.equal(h.state.VerifiedLoading, false); assert.equal(h.state.VerifiedSearching, true);
  assert.equal(h.state.verified[0].meetingCode, 'previous-result');
  slow.resolve({ records: [{ meetingCode: 'matching-result' }], total: 1 }); await request;
  assert.equal(h.state.verified[0].meetingCode, 'matching-result'); assert.equal(h.state.VerifiedSearching, false);
});

test('a failed warm search retains the previous table and reports failure without replacing it by a loader/error screen', async () => {
  const h = screenHarness({ verifiedPager: { getPage: async () => { throw Error('Search index unavailable'); } } });
  h.context.hasVerifiedData.current = true; h.context.commitVerifiedMeetings([{ meetingCode: 'keep' }]);
  await h.verified(true);
  assert.equal(h.state.verified[0].meetingCode, 'keep'); assert.equal(h.state.VerifiedLoading, false);
  assert.equal(h.state.VerifiedLoadError, null); assert.equal(h.state.responsesError, 'Search index unavailable');
});


test('Today renders ready lead rows before a slow client loader finishes', async () => {
  const slow = deferred();
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => [{ meetingCode:'L1' }] }, loadPendingClientMeetings: async () => slow.promise });
  const request = h.pending(true); await flush();
  assert.deepEqual(h.state.Pending.map(row=>row.meetingCode),['L1']); assert.equal(h.state.PendingLoading,false);assert.equal(h.context.hasLoaded.current,false);
  slow.resolve([{meetingCode:'C1'}]);await request;assert.equal(h.state.Pending.length,2);
});

test('Today renders client chunks while its lead request and later client chunks are still pending', async () => {
  const lead = deferred(), clients = deferred();
  const h = screenHarness({ meetingService: { getVerificationMeetings: async () => lead.promise }, loadPendingClientMeetings: async (progress, signal, publish) => { publish([{meetingCode:'C1'}]);return clients.promise; } });
  const request=h.pending(true);await flush();assert.equal(h.state.Pending[0].meetingCode,'C1');assert.equal(h.state.PendingLoading,false);
  clients.resolve([{meetingCode:'C1'},{meetingCode:'C2'}]);await flush();assert.equal(h.state.Pending.length,2);
  lead.resolve([{meetingCode:'L1'}]);await request;assert.deepEqual(h.state.Pending.map(row=>row.meetingCode),['L1','C1','C2']);
});

test('a failed Today source preserves rows from the successful source and recovery clears its warning', async () => {
  let fail=true;
  const h=screenHarness({meetingService:{getVerificationMeetings:async()=>{if(fail)throw Error('Lead API unavailable');return[{meetingCode:'L1'}];}},loadPendingClientMeetings:async()=>[{meetingCode:'C1'}]});
  await h.pending(true);assert.equal(h.state.Pending[0].meetingCode,'C1');assert.equal(h.state.PendingLoadError,null);assert.equal(h.state.todayError,'Lead API unavailable');
  fail=false;await h.pending(true);assert.equal(h.state.Pending.length,2);assert.equal(h.state.todayError,null);assert.equal(h.state.PendingLoading,false);
});

test('an empty fast source does not claim Today is empty before the second source returns', async()=>{
  const clients=deferred();const h=screenHarness({meetingService:{getVerificationMeetings:async()=>[]},loadPendingClientMeetings:async()=>clients.promise});
  const request=h.pending(true);await flush();assert.equal(h.state.PendingLoading,true);assert.equal(h.state.Pending,undefined);
  clients.resolve([{meetingCode:'C1'}]);await request;assert.equal(h.state.Pending.length,1);assert.equal(h.state.PendingLoading,false);
});

test('pending client loader publishes its first ten rows without waiting for later pagination', async()=>{
  const slow=deferred(),snapshots=[],calls=[];
  const data=dataLoader({getPendingVerification:async(page,size)=>{calls.push([page,size]);return page===0?{totalPages:2,content:Array.from({length:25},(_,i)=>rich('P'+i))}:slow.promise;},getMeeting:async()=>{throw Error('Unnecessary detail request');},getProfile:async()=>{throw Error('Unnecessary profile request');}});
  const request=data.loadPendingClientMeetings(()=>{},undefined,rows=>snapshots.push(rows));await flush();
  assert.equal(snapshots[0].length,10);assert.equal(snapshots.at(-1).length,25);assert.deepEqual(calls,[[0,50],[1,50]]);
  slow.resolve({content:[]});assert.equal((await request).length,25);
});

test('removing a verified row updates Today source snapshots so later partial loads cannot resurrect it',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../../SalesCoordinatorScreen.tsx'),'utf8');
  const snippet=source.slice(source.indexOf('  const removePendingMeeting ='),source.indexOf('  const verifyClientMeeting ='));
  const code=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
  const pendingSources={current:{leads:[{meetingCode:'DONE'},{meetingCode:'L1'}],clients:[{meetingCode:'C1'}],partialClients:[{meetingCode:'DONE'}]}};let rows=[{meetingCode:'DONE'},{meetingCode:'L1'},{meetingCode:'C1'}];
  const remove=new Function('pendingSources','setPending',code+';return removePendingMeeting;')(pendingSources,update=>{rows=update(rows);});remove('DONE');
  assert.equal(rows.some(row=>row.meetingCode==='DONE'),false);assert.equal(pendingSources.current.leads.length,1);assert.equal(pendingSources.current.partialClients.length,0);
});

test('Today simple loader renders the default spinner without a simulated percentage or completion-animation gate',()=>{
  const file=fs.readFileSync(path.join(__dirname,'../components/CoordinatorControls.tsx'),'utf8');
  const snippet=file.slice(file.indexOf('export function State('),file.indexOf('export function LoadingProgressBar('));
  const code=ts.transpileModule(snippet,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const exports={};new Function('require','exports','ActivityIndicator','View','Text','Icon','LoadingProgressBar','styles',code)(()=>({jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'Fragment'}),exports,'spinner','view','text','icon','percentage',{});
  const tree=exports.State({loading:true,simple:true,message:''});assert.equal(tree.props.children[0].type,'spinner');
  const screen=fs.readFileSync(path.join(__dirname,'../../SalesCoordinatorScreen.tsx'),'utf8');assert.ok(screen.includes("simple={tab === 'today' || tab === 'responses'}"));
});


test('progressive pending table never requests optional client profiles',async()=>{
  let profiles=0;
  const data=dataLoader({getPendingVerification:async()=>({totalPages:1,content:Array.from({length:25},(_,i)=>({...rich('P'+i),clientCode:'SAME-CLIENT',mobileNumber:undefined}))}),getProfile:async()=>{profiles++;return{clientCode:'SAME-CLIENT',mobileNumber:'9999999999'};}});

  test('Verified loading overlays existing rows without putting a spinner in the search bar', () => {
    const screen = fs.readFileSync(path.join(__dirname, '../../SalesCoordinatorScreen.tsx'), 'utf8');
    const styles = fs.readFileSync(path.join(__dirname, '../../salesCoordinatorStyles.ts'), 'utf8');
    const table = fs.readFileSync(path.join(__dirname, '../components/MeetingTable.tsx'), 'utf8');
    assert.ok(screen.includes('verifiedListBusy ? <View style={[styles.verifiedListOverlay'));
    assert.ok(screen.includes("pointerEvents={verifiedListBusy ? 'none' : 'auto'}"));
    assert.ok(!screen.includes('styles.verifiedSearchLoader'));
    assert.match(styles, /verifiedListOverlay: \{ position: 'absolute'/);
    assert.ok(styles.includes('verifiedRowsLoading: { opacity: 0.55 }'));
    assert.ok(table.includes('export const Cards = memo(function Cards('));
    const header = table.slice(table.indexOf('export function MeetingTableHeader'), table.indexOf('export const Cards'));
    const rows = table.slice(table.indexOf('export const Cards'));
    assert.ok(header.includes("verified ? FILTER_COLUMNS.filter((column) => column.key !== 'leadStatus')"));
    assert.ok(!header.includes("key: 'verifiedBy' as const"));
    assert.ok(!header.includes("'verifiedBy', 'meetingTitle', 'leadStatus'"));
    assert.ok(rows.includes("...(verified ? [] : [['LEAD STATUS'"));
    assert.ok(!rows.includes("['VERIFIED BY', (m: MeetingResponse) => m.verifiedBy]"));
    assert.ok(rows.includes("['LEAD STATUS', (m: MeetingResponse) => m.leadStatus]"));
    assert.match(styles, /pagination: \{[^}]*minHeight: 38[^}]*paddingVertical: 3/);
    assert.match(styles, /paginationCompact: \{ minHeight: 34[^}]*paddingVertical: 2/);
  });
  const rows=await data.loadPendingClientMeetings();assert.equal(rows.length,25);assert.equal(profiles,0);assert.ok(rows.every(row=>row.clientCode==='SAME-CLIENT'));
});


test('Assigned Leads display is independent from Today/Verified loading and errors',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../../SalesCoordinatorScreen.tsx'),'utf8');
 const snippet=source.slice(source.indexOf('  const contentLoading ='),source.indexOf('  const verifiedListBusy ='));
 const evaluate=new Function('tab','loading','error','pendingLoading','pendingLoadError','verifiedLoading','verifiedLoadError','loadingProgress','pendingLoadingProgress','verifiedLoadingProgress',snippet+';return{contentLoading,contentError};');
 assert.deepEqual(evaluate('assignedLeads',true,'Today failure',true,'Pending failure',true,'Verified failure',0,0,0),{contentLoading:false,contentError:null});
 assert.deepEqual(evaluate('today',true,null,true,'Pending failure',false,null,0,0,0),{contentLoading:true,contentError:'Pending failure'});
 assert.deepEqual(evaluate('responses',true,null,false,null,true,'Verified failure',0,0,0),{contentLoading:true,contentError:'Verified failure'});
 assert.match(source,/!contentLoading && !tabLoading.assignedLeads && !tabLoadingError.assignedLeads && !contentError && tab === 'assignedLeads'/);
});
