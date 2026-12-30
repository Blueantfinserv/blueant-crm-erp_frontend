const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const output = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/verifiedMeetingPaging.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const answers = {};
new Function('exports', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/clientVerificationAnswers.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(answers);
const exportsObject = {}; new Function('require', 'exports', output)(name => { assert.equal(name, './clientVerificationAnswers'); return answers; }, exportsObject);
const create = exportsObject.createVerifiedMeetingPager;
const searchOutput = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/verifiedMeetingSearch.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const searchExports = {}; new Function('exports', searchOutput)(searchExports);
const filterOutput = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/coordinatorFilters.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const filterExports = {}; new Function('require', 'exports', filterOutput)(() => ({
  meetingRole: () => 'RM',
  assignedEmployeeDisplayName: meeting => meeting.employeeName ?? meeting.assignedEmployeeName,
}), filterExports);
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const flush = () => new Promise(resolve => setImmediate(resolve));
const row = (prefix, index) => ({ meetingCode: prefix + index, clientName: prefix + index, isClientMeeting: prefix === 'C' });

test('fast client failure while leads are slow produces no unhandled rejection', async () => {
  const lead = deferred(), events = [];
  const observe = error => events.push(error);
  process.on('unhandledRejection', observe);
  try {
    const pager = create({ scope: () => 'A', fetchLeads: async () => [], fetchLeadPage: () => lead.promise,
      fetchClients: async () => { throw Error('Client failed'); }, hydrate: async rows => rows });
    const failed = assert.rejects(pager.getPage(0), /Client failed/);
    await flush(); await flush();
    lead.resolve({ content: [], totalElements: 0, totalPages: 0 });
    await failed; await flush();
    assert.deepEqual(events, []);
  } finally { process.removeListener('unhandledRejection', observe); }
});

test('Assigned To uses backend matching results and retains global employee keyword matches across pages', async () => {
  for (const keyword of ['Vikram', 'VA0607', 'RM']) {
    const entries = Array.from({ length: 105 }, (_, i) => ({ meetingCode: 'C' + i, clientId: i, clientName: 'Alice ' + i,
      assignedEmployeeCode: 'VA0607', assignedEmployeeName: 'Vikram', employeeRole: 'RM', verificationStatus: 'VERIFIED' }));
    const pager = create({ scope: () => 'A', fetchLeads: async () => [], hydrate: async rows => rows,
      fetchClients: async () => { throw Error('Assigned To must not read the client catalog'); },
      searchLeads: async query => { assert.deepEqual(query.salesPersonNames, ['Vikram']); assert.equal(query.keyword, keyword); return []; },
      searchClients: async (query, filters) => { assert.equal(query, keyword); assert.equal(filters.employeeName, 'Vikram'); return entries.map(entry => ({...entry, employeeName: entry.assignedEmployeeName})); } });
    const filter = { key: keyword, search: keyword, clientFilters: { employeeName: 'Vikram' }, matches: rows => filterExports.filterMeetingRecords(rows.filter(row => searchExports.matchesVerifiedMeetingSearch(row, keyword)), { employeeName: 'Vikram' }) };
    assert.equal((await pager.getPage(0, undefined, undefined, filter)).records.length, 100);
    assert.equal((await pager.getPage(1, undefined, undefined, filter)).records.length, 5);
    assert.equal((await pager.getPage(0, undefined, undefined, { ...filter, key: keyword + '-other', matches: rows => filterExports.filterMeetingRecords(rows, { employeeName: 'Other' }) })).records.length, 0);
  }
});

test('SC role retains its catalog path while Assigned To uses matching source searches', async () => {
  const requests = [], leads = [{
    meetingCode: 'SC-LEAD', clientName: 'Lead record', employeeName: 'Divya Gupta',
    employeeRole: 'SALES_COORDINATOR', verificationStatus: 'VERIFIED',
  }];
  const pages = [
    [
      { meetingCode: 'SC-CLIENT', clientId: 1, clientCode: 'C1', clientName: 'Client record', assignedEmployeeCode: 'DV0101',
        assignedEmployeeName: 'Divya Gupta', employeeRole: 'RELATIONSHIP_MANAGER', meetingDate: '2026-11-25',
        nextPlanDate: '2026-12-01', meetingConducted: 'CONDUCTED', aloneWith: 'SELF', verificationStatus: 'VERIFIED' },
      { meetingCode: 'RM-CLIENT', clientId: 2, clientCode: 'C2', clientName: 'Another record', assignedEmployeeCode: 'RM1',
        assignedEmployeeName: 'Rajat', employeeRole: 'RELATIONSHIP_MANAGER', meetingDate: '2026-11-25',
        nextPlanDate: '2026-12-01', meetingConducted: 'CONDUCTED', aloneWith: 'SELF', verificationStatus: 'VERIFIED' },
    ],
    [{ meetingCode: 'PENDING-SC', clientId: 3, clientCode: 'C3', clientName: 'Pending record', assignedEmployeeCode: 'DV0101',
      assignedEmployeeName: 'Divya Gupta', employeeRole: 'SALES_COORDINATOR', verificationStatus: 'PENDING' }],
  ];
  let leadReads = 0, searchReads = 0, detailReads = 0;
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => { leadReads++; return leads; },
    fetchClients: async (page, size) => {
      requests.push([page, size]);
      return { content: pages[page], totalPages: pages.length, totalElements: 3 };
    },
    searchLeads: async query => { assert.deepEqual(query.salesPersonNames, ['Divya Gupta']); return leads; },
    searchClients: async () => { searchReads++; return [{ ...pages[0][0], employeeName: 'Divya Gupta', isClientMeeting: true }]; },
    hydrate: async () => { detailReads++; throw Error('Filter catalog must not hydrate meeting details'); },
  });
  const roleFilter = {
    key: 'sc-role',
    clientFilters: { employeeRole: 'SC' },
    matches: records => records.filter(record => record.employeeRole === 'SALES_COORDINATOR' || record.employeeName === 'Divya Gupta'),
  };
  const assignedFilter = {
    key: 'sc-assigned-to',
    clientFilters: { employeeName: 'Divya Gupta' },
    matches: records => records.filter(record => record.employeeName === 'Divya Gupta'),
  };

  const roleResults = await pager.getPage(0, undefined, undefined, roleFilter);
  const assignedResults = await pager.getPage(0, undefined, undefined, assignedFilter);
  const catalog = await pager.getFilterCatalog();

  assert.deepEqual(roleResults.records.map(record => record.meetingCode), ['SC-LEAD', 'SC-CLIENT']);
  assert.deepEqual(assignedResults.records.map(record => record.meetingCode), ['SC-LEAD', 'SC-CLIENT']);
  assert.equal(roleResults.total, 2);
  assert.equal(assignedResults.total, 2);
  assert.ok(catalog.some(record => record.employeeName === 'Divya Gupta'));
  assert.deepEqual(requests, [[0, 500], [1, 500]]);
  assert.equal(leadReads, 1);
  assert.equal(searchReads, 1);
  assert.equal(detailReads, 0);
});

test('local-only filters reuse matching client candidates and cache invalidates with the pager', async () => {
  let searches = 0;
  const entries = [
    { meetingCode: 'C1', meetingTitle: 'Client Meeting', meetingConducted: 'CONDUCTED', isClientMeeting: true },
    { meetingCode: 'C2', meetingTitle: 'Other Meeting', meetingConducted: 'NOT_CONDUCTED', isClientMeeting: true },
  ];
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => [],
    fetchClients: async () => { throw Error('Client search must not fall back to list paging'); },
    hydrate: async rows => rows,
    searchClients: async () => { searches++; return entries; },
  });
  const getFilteredPage = (key, filters) => pager.getPage(0, undefined, undefined, {
    key,
    clientFilters: filters,
    matches: records => filterExports.filterMeetingRecords(records, filters),
  });

  assert.deepEqual((await getFilteredPage('conducted', { meetingConducted: 'CONDUCTED' })).records.map(row => row.meetingCode), ['C1']);
  assert.deepEqual((await getFilteredPage('combined', { meetingConducted: 'CONDUCTED', meetingTitle: 'Client Meeting' })).records.map(row => row.meetingCode), ['C1']);
  assert.equal(searches, 1, 'adding a local-only filter reuses the same globally matched client set');
  pager.clear();
  await getFilteredPage('after-clear', { meetingConducted: 'CONDUCTED' });
  assert.equal(searches, 2, 'clearing the session snapshot invalidates candidate results');
});

function fixture({ leadCount = 30, clientCount = 260, omitTotal = false, hydrate } = {}) {
  let scope = 'login-A', leadReads = 0;
  const requests = [], detailCodes = [], clients = Array.from({ length: clientCount }, (_, i) => row('C', i));
  const pager = create({
    scope: () => scope,
    fetchLeads: async () => { leadReads++; return Array.from({ length: leadCount }, (_, i) => row('L', i)); },
    fetchClients: async (page, size) => { requests.push([page, size]); return { content: clients.slice(page * size, (page + 1) * size), totalPages: Math.ceil(clientCount / size), ...(omitTotal ? {} : { totalElements: clientCount }) }; },
    hydrate: async (entries, signal) => { detailCodes.push(...entries.map(entry => entry.meetingCode)); return hydrate ? hydrate(entries, signal) : entries; },
  });
  return { pager, requests, detailCodes, leadReads: () => leadReads, changeScope: () => { scope = 'login-B'; } };
}

test('normal browsing loads exactly the requested 100-row combined page without background prefetch', async () => {
  const h = fixture(); const snapshots = [];
  const first = await h.pager.getPage(0, undefined, page => snapshots.push(page));
  assert.equal(first.total, 290); assert.equal(first.records.length, 100);
  assert.deepEqual(h.requests, [[0,100]]); assert.equal(h.detailCodes.length, 70);
  assert.equal(first.records[0].meetingCode, 'L0'); assert.equal(first.records[99].meetingCode, 'C69');
  await flush(); assert.deepEqual(h.requests, [[0,100]], 'no later page starts in the background');
  assert.equal(snapshots[0].records.length, 30); assert.equal(snapshots[1].records.length, 31);
  const second = await h.pager.getPage(1);
  assert.equal(second.records.length, 100); assert.equal(second.records[0].meetingCode, 'C70'); assert.equal(second.records[99].meetingCode, 'C169');
  assert.deepEqual(h.requests, [[0,100],[1,100]]);
  const last = await h.pager.getPage(2);
  assert.equal(last.records.length, 90); assert.equal(last.records[0].meetingCode, 'C170'); assert.equal(last.records.at(-1).meetingCode, 'C259');
  assert.equal(h.leadReads(), 1);
});

test('returning to a visited page reuses it; sync and account changes invalidate cached pages', async () => {
  const h = fixture(); await h.pager.getPage(0); await h.pager.getPage(1);
  const before = [h.requests.length, h.detailCodes.length];
  await h.pager.getPage(0); assert.deepEqual([h.requests.length, h.detailCodes.length], before);
  h.pager.clear(); await h.pager.getPage(0); assert.equal(h.leadReads(), 2);
  h.changeScope(); await h.pager.getPage(0); assert.equal(h.leadReads(), 3);
});

test('lead-only pages never hydrate client rows and empty lists have an exact zero total', async () => {
  const h = fixture({ leadCount: 250 }); const first = await h.pager.getPage(0);
  assert.equal(first.records.length, 100); assert.equal(h.detailCodes.length, 0); assert.deepEqual(h.requests, [[0,100]]);
  const empty = fixture({ leadCount: 0, clientCount: 0 }); assert.deepEqual(await empty.pager.getPage(0), { records: [], total: 0 });
});

test('initial and subsequent pages use paginated verified-lead search without reading full lead history', async () => {
  const leadRecords = Array.from({ length: 250 }, (_, index) => row('L', index));
  const clientRecords = Array.from({ length: 260 }, (_, index) => row('C', index));
  const leadPages = [], clientPages = [], hydrated = [];
  let leadDetails = 0;
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => { throw Error('The unpaged verified history must not be used for normal pagination'); },
    fetchLeadPage: async (page, size) => {
      leadPages.push([page, size]);
      return { content: leadRecords.slice(page * size, (page + 1) * size), totalElements: leadRecords.length, totalPages: 3 };
    },
    hydrateLeadPage: async records => { leadDetails += records.length; return records; },
    fetchClients: async (page, size) => {
      clientPages.push([page, size]);
      return { content: clientRecords.slice(page * size, (page + 1) * size), totalElements: clientRecords.length, totalPages: 3 };
    },
    hydrate: async entries => { hydrated.push(...entries.map(entry => entry.meetingCode)); return entries; },
  });

  const first = await pager.getPage(0);
  assert.equal(first.total, 510);
  assert.deepEqual(first.records.map(record => record.meetingCode), leadRecords.slice(0, 100).map(record => record.meetingCode));
  assert.deepEqual(leadPages, [[0, 100]]);
  assert.deepEqual(clientPages, [[0, 100]]);
  assert.deepEqual(hydrated, []);
  assert.equal(leadDetails, 0);

  const third = await pager.getPage(2);
  assert.deepEqual(third.records.slice(0, 50).map(record => record.meetingCode), leadRecords.slice(200).map(record => record.meetingCode));
  assert.deepEqual(third.records.slice(50).map(record => record.meetingCode), clientRecords.slice(0, 50).map(record => record.meetingCode));
  assert.equal(third.total, 510);
  assert.deepEqual(leadPages, [[0, 100], [2, 100]]);
  assert.deepEqual(clientPages, [[0, 100]]);
  assert.equal(hydrated.length, 50);
  assert.equal(leadDetails, 0);
});

test('first verified lead page is published before client data and authoritative counts finish', async () => {
  const blocked = deferred(), snapshots = [];
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => { throw Error('Unpaged lead request must not run'); },
    fetchLeadPage: async () => ({ content: Array.from({ length: 100 }, (_, index) => row('L', index)), totalElements: 150, totalPages: 2 }),
    fetchClients: async () => blocked.promise,
    hydrate: async entries => entries,
  });
  const request = pager.getPage(0, undefined, result => snapshots.push(result));
  for (let index = 0; index < 8; index++) await flush();
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].records.length, 100);
  assert.equal(snapshots[0].total, 150);
  blocked.resolve({ content: [], totalElements: 0, totalPages: 1 });
  assert.equal((await request).total, 150);
  assert.equal(snapshots.at(-1).total, 150);
});

test('paged verified leads never publish explicit pending or rejected records', async () => {
  const snapshots = [];
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => { throw Error('Unpaged lead request must not run'); },
    fetchLeadPage: async () => ({
      content: [
        { meetingCode: 'PENDING', verificationStatus: 'PENDING' },
        { meetingCode: 'REJECTED', verificationStatus: 'REJECTED' },
        { meetingCode: 'VERIFIED', verificationStatus: 'VERIFIED' },
      ],
      totalElements: 3,
      totalPages: 1,
    }),
    fetchClients: async () => ({ content: [], totalElements: 0, totalPages: 1 }),
    hydrate: async entries => entries,
  });
  const result = await pager.getPage(0, undefined, page => snapshots.push(page));
  assert.deepEqual(result.records.map(record => record.meetingCode), ['VERIFIED']);
  assert.ok(snapshots.every(snapshot => snapshot.records.every(record => record.verificationStatus === 'VERIFIED')));
});

test('older pagination metadata gets an exact final-page count without hydrating unvisited last-page records', async () => {
  const h = fixture({ omitTotal: true }); const result = await h.pager.getPage(0);
  assert.equal(result.total, 290); assert.deepEqual(h.requests, [[0,100],[2,100]]);
  assert.ok(h.detailCodes.every(code => Number(code.slice(1)) < 70));
});

test('first-page rows publish before an exact count request for the final client page completes', async () => {
  const last = deferred(), snapshots = [], requested = [];
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => [],
    fetchClients: async page => {
      requested.push(page);
      if (page === 0) return { content: Array.from({ length: 100 }, (_, i) => row('C', i)), totalPages: 2 };
      return last.promise;
    },
    hydrate: async entries => entries,
  });
  const request = pager.getPage(0, undefined, result => snapshots.push(result));
  for (let i = 0; i < 8; i++) await flush();
  assert.deepEqual(requested, [0, 1]);
  assert.equal(snapshots.at(-1).records.length, 100);
  last.resolve({ content: Array.from({ length: 37 }, (_, i) => row('C', i + 100)), totalPages: 2 });
  const result = await request;
  assert.equal(result.total, 137);
  assert.equal(result.records.length, 100);
});

test('complete client rows render before a slow lead list resolves, then settle into combined order', async () => {
  const lead = deferred(), snapshots = [], hydrated = [];
  const entries = Array.from({ length: 100 }, (_, index) => ({
    ...row('C', index), clientCode: `CLIENT-${index}`, clientName: `Client ${index}`,
    assignedEmployeeCode: 'DV0101', assignedEmployeeName: 'Divya', meetingDate: '2026-01-01',
    nextPlanDate: '2026-01-02', meetingConducted: 'CONDUCTED', aloneWith: 'SELF', meetingMode: 'PHONE',
  }));
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => lead.promise,
    fetchClients: async () => ({ content: entries, totalPages: 1, totalElements: entries.length }),
    canRenderPreview: () => true,
    hydrate: async records => { hydrated.push(...records.map(record => record.meetingCode)); return records; },
  });
  const request = pager.getPage(0, undefined, result => snapshots.push(result));
  for (let i = 0; i < 8; i++) await flush();
  assert.equal(snapshots[0].records.length, 20);
  assert.equal(snapshots[0].records[0].meetingCode, 'C0');
  assert.equal(hydrated.length, 20);
  lead.resolve(Array.from({ length: 30 }, (_, index) => row('L', index)));
  const result = await request;
  assert.equal(result.total, 130);
  assert.equal(result.records[0].meetingCode, 'L0');
  assert.equal(result.records[99].meetingCode, 'C69');
  assert.equal(hydrated.filter(code => code === 'C0').length, 1, 'preview hydration is reused in the settled page');
});

test('global filters and export explicitly load complete history; filtered pages then reuse the snapshot', async () => {
  const h = fixture({ leadCount: 0 }); await h.pager.getPage(0);
  assert.deepEqual(h.requests, [[0,100]]);
  const filter = { key: 'late-client', matches: rows => rows.filter(row => row.meetingCode === 'C259') };
  const selected = await h.pager.getPage(0, undefined, undefined, filter);
  assert.equal(selected.total, 1); assert.equal(selected.records[0].meetingCode, 'C259');
  const count = h.requests.length; await h.pager.getPage(0, undefined, undefined, filter); assert.equal(h.requests.length, count);
  const exported = await h.pager.loadAll(); assert.equal(exported.length, 260); assert.equal(exported.at(-1).meetingCode, 'C259');
});

test('query-cache eviction never clears the full catalog reused by filters and export', async () => {
  const h = fixture({ leadCount: 0 });
  await h.pager.getPage(0);
  const full = await h.pager.getCatalog();
  const readsAfterCatalog = h.requests.length;
  for (let index = 0; index < 14; index++) {
    const filter = { key: `query-${index}`, matches: rows => rows.filter(row => row.meetingCode === `C${index}`) };
    const result = await h.pager.getPage(0, undefined, undefined, filter);
    assert.equal(result.total, 1);
  }
  assert.equal((await h.pager.getCatalog()).length, full.length);
  assert.equal((await h.pager.loadAll()).length, full.length);
  assert.equal(h.requests.length, readsAfterCatalog, 'query churn and export reuse the complete catalog');
});

test('combined global search and column filters share the same 151-row result across pages and export', async () => {
  const rows = Array.from({ length: 250 }, (_, index) => ({
    ...row('C', index), clientName: `Client ${index}`, employeeName: index % 4 === 0 ? 'Rajat' : 'Divya',
    leadStatus: index % 5 === 0 ? 'PENDING' : 'VERIFIED',
  }));
  const requests = [];
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => [],
    fetchClients: async (page, size) => {
      requests.push(page);
      return { content: rows.slice(page * size, (page + 1) * size), totalPages: 3, totalElements: rows.length };
    },
    hydrate: async entries => entries,
  });
  const filters = { employeeName: 'Divya', leadStatus: 'VERIFIED' };
  const filter = {
    key: JSON.stringify(['Client', filters]), search: 'Client', requiresFullRecords: true,
    matches: records => filterExports.filterMeetingRecords(
      records.filter(record => searchExports.matchesVerifiedMeetingSearch(record, 'Client')), filters),
  };
  const first = await pager.getPage(0, undefined, undefined, filter);
  const second = await pager.getPage(1, undefined, undefined, filter);
  const exportSnapshot = await pager.loadAll();
  const exported = filterExports.filterMeetingRecords(
    exportSnapshot.filter(record => searchExports.matchesVerifiedMeetingSearch(record, 'Client')), filters);
  assert.equal(first.total, 150);
  assert.equal(second.total, 150);
  assert.equal(first.records.length, 100);
  assert.equal(second.records.length, 50);
  assert.deepEqual([...first.records, ...second.records].map(record => record.meetingCode), exported.map(record => record.meetingCode));
  assert.deepEqual(requests, [0, 1, 2], 'filtering and export reuse the complete three-page snapshot');
});

test('cancelled page cannot publish/cache late results or overwrite the replacement page', async () => {
  const blocked = deferred(); let first = true;
  const h = fixture({ leadCount: 0, hydrate: async entries => { if (first) { first = false; await blocked.promise; } return entries; } });
  const controller = new AbortController(), published = [];
  const old = h.pager.getPage(0, controller.signal, page => published.push(page)); await flush(); controller.abort();
  const replacement = await h.pager.getPage(1); blocked.resolve();
  await assert.rejects(old, error => error.name === 'AbortError'); assert.equal(published.length, 0);
  assert.equal(replacement.records[0].meetingCode, 'C100');
});

test('invalidation during a page load rejects obsolete results instead of repopulating the cache', async () => {
  const blocked = deferred(); let wait = true;
  const h = fixture({ leadCount: 0, hydrate: async entries => { if (wait) { wait = false; await blocked.promise; } return entries; } });
  const old = h.pager.getPage(0); await flush(); h.pager.clear(); blocked.resolve();
  await assert.rejects(old, error => error.name === 'AbortError');
  await h.pager.getPage(0); assert.equal(h.leadReads(), 2);
});


test('global filter consumers share one catalog fetch and one cancellation does not cancel another consumer', async () => {
  const blocked = deferred(); let wait = true;
  const h = fixture({ leadCount: 0, hydrate: async entries => { if (wait) { wait = false; await blocked.promise; } return entries; } });
  const firstController = new AbortController(), secondController = new AbortController();
  const first = h.pager.getCatalog(firstController.signal), second = h.pager.getCatalog(secondController.signal);
  await flush(); firstController.abort();
  await assert.rejects(first, error => error.name === 'AbortError');
  blocked.resolve(); assert.equal((await second).length, 260);
  assert.equal(h.leadReads(), 1); assert.deepEqual(h.requests, [[0,100],[1,100],[2,100]]);
});


test('name search uses the matching-client path and paginates matches without loading the all-meeting catalog', async () => {
  let searches = 0;
  const pager = create({ scope: () => 'session', fetchLeads: async () => [],
    fetchClients: async () => { throw Error('Name search must not scan all meeting pages through the UI pager'); },
    hydrate: async () => { throw Error('Name search must not hydrate every meeting'); },
    searchRecords: async query => { searches++; assert.equal(query, 'Arpit'); return Array.from({length:150},(_,i)=>({meetingCode:'MATCH'+i,clientName:'Arpit '+i})); },
  });
  const filter = { key: 'Arpit', search: 'Arpit', matches: rows => rows };
  assert.equal((await pager.getPage(0,undefined,undefined,filter)).records.length,100);
  const next = await pager.getPage(1,undefined,undefined,filter);
  assert.equal(next.records.length,50); assert.equal(next.total,150); assert.equal(searches,1);
});

test('name search hydrates only the visible page and reuses its hydrated rows on repeat navigation', async () => {
  const hydrated = [];
  const pager = create({
    scope: () => 'session',
    fetchLeads: async () => [],
    fetchClients: async () => { throw Error('Name search must not load the complete catalog'); },
    hydrate: async entries => entries,
    searchRecords: async () => Array.from({ length: 250 }, (_, index) => ({ meetingCode: `MATCH-${index}`, clientName: `Client ${index}`, isClientMeeting: true })),
    hydrateSearchPage: async records => {
      hydrated.push(...records.map(record => record.meetingCode));
      return records.map(record => ({ ...record, meetingDate: '2026-01-01' }));
    },
  });
  const filter = { key: 'Client', search: 'Client', hydrateSearchPage: true, matches: records => records };
  const first = await pager.getPage(0, undefined, undefined, filter);
  const second = await pager.getPage(1, undefined, undefined, filter);
  await pager.getPage(0, undefined, undefined, filter);
  assert.equal(first.records.length, 100);
  assert.equal(second.records.length, 100);
  assert.equal(hydrated.length, 200);
  assert.equal(new Set(hydrated).size, 200);
});


test('combined keyword search uses backend lead search and the existing client search without an unfiltered lead-list read',async()=>{
 const calls=[];const pager=create({scope:()=> 'A',fetchLeads:async()=>{throw Error('Unfiltered lead list must not be fetched');},fetchClients:async()=>{throw Error('No client catalog on keyword search');},hydrate:async()=>[],
 searchLeads:async query=>{calls.push(query);return[{meetingCode:'LEAD',clientName:'Arpit'}];},searchRecords:async()=>[{meetingCode:'CLIENT',clientName:'Arpit',isClientMeeting:true}]});
 const result=await pager.getPage(0,undefined,undefined,{key:'Arpit',search:'Arpit',leadQuery:{keyword:'Arpit'},matches:rows=>rows});
 assert.deepEqual(calls,[{keyword:'Arpit'}]);assert.equal(result.total,2);assert.deepEqual(result.records.map(row=>row.meetingCode),['LEAD','CLIENT']);
});

test('salesperson-only filter queries backend leads and a client-only catalog, preserving the client portion',async()=>{
 let clientReads=0;const pager=create({scope:()=> 'A',fetchLeads:async()=>{throw Error('Do not fetch unfiltered leads');},fetchClients:async()=>{clientReads++;return{content:[row('C',1)],totalPages:1,totalElements:1};},hydrate:async entries=>entries,
 searchLeads:async query=>{assert.deepEqual(query.salesPersonNames,['Rajat']);return[{meetingCode:'L1'}];}});
 const result=await pager.getPage(0,undefined,undefined,{key:'Rajat',leadQuery:{salesPersonNames:['Rajat']},matches:rows=>rows});assert.equal(result.records.length,2);assert.equal(clientReads,1);
});

test('date-only filter uses lead search candidates instead of the unfiltered lead list',async()=>{
 const calls=[];
 const pager=create({scope:()=> 'A',fetchLeads:async()=>{throw Error('Unfiltered lead list must not be fetched');},fetchClients:async()=>{throw Error('Date search must not load the client catalog');},hydrate:async()=>[],
  searchLeads:async query=>{calls.push(query);return[{meetingCode:'L1',meetingDate:'2026-11-13'}];},searchClients:async()=>[]});
 const result=await pager.getPage(0,undefined,undefined,{key:'date-only',clientFilters:{meetingDate:'range:2026-11-13,2026-11-13'},leadQuery:{meetingDate:'range:2026-11-13,2026-11-13'},matches:rows=>rows});
 assert.deepEqual(calls,[{meetingDate:'range:2026-11-13,2026-11-13'}]);
 assert.deepEqual(result.records.map(record=>record.meetingCode),['L1']);
});


test('Verified first client row publishes before the remaining first-page details finish, with only three active reads',async()=>{
  const gates=new Map(),started=[],snapshots=[];let active=0,peak=0;
  const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async()=>({content:Array.from({length:5},(_,i)=>row('C',i)),totalElements:5,totalPages:1}),
    hydrate:async entries=>{const code=entries[0].meetingCode;started.push(code);peak=Math.max(peak,++active);await new Promise(done=>gates.set(code,done));active--;return entries;}});
  const request=pager.getPage(0,undefined,result=>snapshots.push(result));await flush();assert.deepEqual(started,['C0','C1','C2']);
  gates.get('C0')();await flush();assert.equal(snapshots[0].records.length,1);assert.equal(snapshots[0].records[0].meetingCode,'C0');assert.ok(started.includes('C3'));
  gates.get('C2')();await flush();assert.equal(snapshots.at(-1).records.length,1,'server order stays stable despite out-of-order network completion');
  gates.get('C1')();await flush();gates.get('C3')();gates.get('C4')();
  const result=await request;assert.equal(peak,3);assert.deepEqual(result.records.map(row=>row.meetingCode),['C0','C1','C2','C3','C4']);
});

test('Verified per-record first-page hydration shares one profile-request map and never fetches an unvisited page',async()=>{
  let cache;const requested=[];
  const pager=create({scope:()=> 'A',fetchLeads:async()=>[],fetchClients:async(page,size)=>{requested.push([page,size]);return{content:Array.from({length:100},(_,i)=>row('C',i)),totalElements:300,totalPages:3};},
    hydrate:async(entries,signal,profiles)=>{assert.ok(profiles instanceof Map);if(cache)assert.equal(profiles,cache);cache=profiles;return entries;}});
  const result=await pager.getPage(0);assert.equal(result.records.length,100);assert.deepEqual(requested,[[0,100]]);
});
