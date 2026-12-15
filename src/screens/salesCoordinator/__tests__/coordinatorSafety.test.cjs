const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const flush = () => new Promise(resolve => setImmediate(resolve));
function harness({ failRefresh = false } = {}) {
  const cache = new Map(), persistent = {};
  const makeStore = () => ({ getItem(k) { return this[k] ?? null; }, setItem(k,v) { this[k] = v; }, removeItem(k) { delete this[k]; } });
  const window = { localStorage: makeStore(), sessionStorage: makeStore() };
  let user = { id: 1, employeeId: 'A', fullName: 'A', role: 'PC_COORDINATOR' }, refreshes = 0, reads = 0;
  const tokens = accessToken => ({ accessToken, refreshToken: 'refresh', expiresIn: 3600 });
  const authApi = {
    login: async () => ({ user, tokens: tokens('expired'), success: true }),
    refreshToken: async () => { refreshes++; await flush(); if (failRefresh) throw Error('Refresh denied'); return tokens('valid'); },
    getCurrentUser: async () => user, logout: async () => {},
  };
  class AuthApiError extends Error {}
  function load(file) {
    file = path.resolve(file); if (cache.has(file)) return cache.get(file);
    const exports = {}; cache.set(file, exports);
    const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    new Function('require','exports','window','fetch', output)(name => {
      if (name === 'react-native') return { Platform: { OS: 'web' } };
      if (name === 'expo-secure-store') return { getItemAsync: async k => persistent[k] ?? null, setItemAsync: async(k,v) => { persistent[k] = v; }, deleteItemAsync: async k => { delete persistent[k]; } };
      if (name.endsWith('/api/auth')) return { authApi, AuthApiError };
      if (name.endsWith('/clientMeetingChanges')) return { subscribeClientMeetingChanges() {}, publishClientMeetingChange() {} };
      return name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name);
    }, exports, window, async(url, init) => {
      reads++; await flush(); const ok = init.headers.Authorization === 'Bearer valid';
      return { ok, status: ok ? 200 : 401, headers: { get: () => null }, json: async () => ({ success: ok, data: { meetingCode: url.split('/').pop() } }) };
    });
    return exports;
  }
  return { load, window, switchUser: value => { user = value; }, counts: () => ({ refreshes, reads }) };
}

test('five expired-token reads use one real auth refresh, including queued reads, with no false AbortError', async () => {
  const h = harness(), auth = h.load('src/services/AuthService.ts').authService;
  await auth.login({ rememberMe: true });
  const storage = h.load('src/services/SecureStorageService.ts').SecureStorageService, scope = storage.getSessionScope();
  const api = h.load('src/api/clientMeeting.ts').clientMeetingApi;
  const results = await Promise.all(Array.from({ length: 5 }, (_,i) => api.getMeeting('M'+i, undefined, 'v1')));
  assert.equal(results.length, 5); assert.equal(h.counts().refreshes, 1); assert.equal(storage.getSessionScope(), scope);
  console.log('401 reproduction: 5/5 succeeded; refresh operations=' + h.counts().refreshes + '; HTTP fetches=' + h.counts().reads);
});

test('refresh failure signs out and rejects all five reads without AbortError or infinite refresh', async () => {
  const h = harness({ failRefresh: true }), auth = h.load('src/services/AuthService.ts').authService;
  await auth.login({ rememberMe: true });
  const api = h.load('src/api/clientMeeting.ts').clientMeetingApi;
  const results = await Promise.allSettled(Array.from({ length: 5 }, (_,i) => api.getMeeting('M'+i)));
  assert.ok(results.every(result => result.status === 'rejected' && result.reason.name !== 'AbortError'));
  assert.equal(h.counts().refreshes, 1); assert.equal(auth.getState().isAuthenticated, false);
});

test('logout/account switch/re-login isolate persistent records and purge global/current keys', async () => {
  const h = harness(), auth = h.load('src/services/AuthService.ts').authService;
  const storage = h.load('src/screens/salesCoordinator/verifiedMeetingStorage.ts');
  await auth.login({ rememberMe: true });
  const rows = [{ meetingCode: 'A1', clientCode: 'CLIENT-A', isClientMeeting: true, verificationStatus: 'VERIFIED' }];
  await storage.saveStoredVerifiedClientMeetings(rows, 'A'); assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('A'), rows);
  h.window.localStorage.setItem('blueant.pc.verifiedClientMeetings.all', JSON.stringify(rows));
  h.window.localStorage.setItem('blueant.pc.verifiedClientMeetings.current', JSON.stringify(rows));
  await auth.logout(); assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('A'), []);
  assert.equal(h.window.localStorage.getItem('blueant.pc.verifiedClientMeetings.all'), null);
  h.switchUser({ id: 2, employeeId: 'B' }); await auth.login({ rememberMe: true });
  assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('B'), []);
  assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('A'), []);
  await storage.saveStoredVerifiedClientMeetings([{ ...rows[0], verificationStatus: 'REJECTED' }], 'B');
  assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('B'), []);
  h.switchUser({ id: 1, employeeId: 'A' }); await auth.login({ rememberMe: true });
  assert.deepEqual(await storage.loadStoredVerifiedClientMeetings('A'), []);
});

test('client autofill requires unambiguous stable identity even when names and mobile numbers match', () => {
  const h = harness(), prior = h.load('src/screens/salesCoordinator/coordinatorData.ts').priorClientVerification;
  const a = { clientCode: 'CLIENT-A', clientName: 'Same', mobileNumber: '9999999999', blueantAppUsed: 'YES', isClientMeeting: true };
  const b = { ...a, clientCode: 'CLIENT-B', blueantAppUsed: 'NO' };
  assert.equal(prior(b, [a,b]).blueantAppUsed, 'NO');
  assert.equal(prior(b, [a]), undefined);
  assert.equal(prior({ clientName: 'Same', mobileNumber: a.mobileNumber }, [a,b]), undefined);
  assert.equal(prior(b, [b, { ...b, blueantAppUsed: 'YES' }]), undefined);
  assert.equal(prior(b, [{ ...b, clientId: 1 }, { ...b, clientId: 2 }]), undefined);
  assert.equal(prior({ clientId: 2 }, [{ ...b, clientId: 2 }]).blueantAppUsed, 'NO');
  console.log('Shared-mobile reproduction: CLIENT-B=NO; CLIENT-A history excluded; ambiguous identity unlocked');
});

test('export list failure cancels remaining work and produces no download', async () => {
  const source = fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
  const snippet = source.slice(source.indexOf('  const exportVerifiedMeetings ='), source.indexOf('  const salesPersonNamesByCode ='));
  const code = ts.transpileModule(snippet, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  let calls = 0, downloads = 0, error; const signals = [];
  const ctx = { verifiedExportInFlight: { current: false }, Platform: { OS: 'web' }, backgroundControllers: { current: new Set() }, mounted: { current: true },
    verifiedView: { current: { search: '', filters: {} } }, verifiedPager: { exportMatches: async (view, signal) => { calls++; signals.push(signal); throw Error('HTTP 403'); } }, matchesVerifiedMeetingSearch: () => true, filterMeetingRecords: rows => rows, setExportingVerified() {}, setVerifiedExportProgress() {}, setVerifiedExportError: value => { error = value; }, clientMeetingApi: {}, visibleVerifiedMeetings: Array.from({ length: 20 }, (_, i) => ({ meetingCode: 'M'+i })),
    useRef: value => ({current:value}), useCallback: value => value,
    SecureStorageService: { getSessionScope: () => 'user:session' },
    resolveVerifiedSummaryExportFields: async () => assert.fail('Failed lists must not proceed to enrichment'),
    downloadCsv: () => { downloads++; },
  };
  const run = new Function('ctx', 'with(ctx) {' + code + '; return exportVerifiedMeetings; }')(ctx);
  await run(); await flush();
  assert.equal(downloads, 0); assert.equal(calls, 1); assert.ok(signals.every(signal => signal.aborted));
  assert.match(error, /Export not downloaded: HTTP 403/); assert.equal(ctx.verifiedExportInFlight.current, false);
});


test('same-user re-login and another browser tab login never reuse a prior session detail cache', async () => {
  const h = harness(), auth = h.load('src/services/AuthService.ts').authService;
  const storage = h.load('src/services/SecureStorageService.ts').SecureStorageService;
  await auth.login({ rememberMe: true });
  const api = h.load('src/api/clientMeeting.ts').clientMeetingApi;
  await api.getMeeting('M1', undefined, 'v1'); const before = h.counts().reads;
  await api.getMeeting('M1', undefined, 'v1'); assert.equal(h.counts().reads, before);
  const first = storage.getSessionScope();
  await auth.login({ rememberMe: true }); assert.notEqual(storage.getSessionScope(), first);
  await api.getMeeting('M1', undefined, 'v1'); assert.ok(h.counts().reads > before);
  const next = h.counts().reads;
  h.window.localStorage.setItem('blueant.sessionScope', 'different-tab-login');
  await api.getMeeting('M1', undefined, 'v1'); assert.equal(h.counts().reads, next + 1);
});


test('obsolete 401 cannot refresh or replay a request in a replacement login session', async () => {
  const h = harness(), auth = h.load('src/services/AuthService.ts').authService;
  await auth.login({ rememberMe: true });
  const request = h.load('src/api/authenticatedRequest.ts').requestWithSessionRefresh;
  let release; const old = request('expired', () => new Promise(resolve => { release = resolve; }));
  await auth.logout(); h.switchUser({ id: 2, employeeId: 'B' }); await auth.login({ rememberMe: true });
  release({ status: 401 }); assert.equal((await old).status, 401); assert.equal(h.counts().refreshes, 0);
  assert.equal(auth.getState().user.employeeId, 'B');
});


test('an obsolete auth refresh cannot overwrite credentials after another tab replaces the session', async () => {
  const h = harness(), auth = h.load('src/services/AuthService.ts').authService;
  await auth.login({ rememberMe: true });
  const refreshing = auth.refreshSession(); await flush();
  h.window.localStorage.setItem('blueant.sessionScope', 'replacement-session');
  h.window.localStorage.setItem('blueant.accessToken', 'replacement-token');
  await refreshing;
  const storage = h.load('src/services/SecureStorageService.ts').SecureStorageService;
  assert.equal(storage.getSessionScope(), 'replacement-session'); assert.equal(await storage.getToken(), 'replacement-token');
});

test('profile and autofill reads bypass value caches so newer server data is requested', async () => {
  const h = harness(), auth = h.load('src/services/AuthService.ts').authService;
  await auth.login({ rememberMe: true }); await auth.refreshSession();
  const api = h.load('src/api/clientMeeting.ts').clientMeetingApi;
  const before = h.counts().reads;
  await api.getProfile('C1', undefined, 'pc-profile'); await api.getProfile('C1', undefined, 'pc-profile');
  await api.getVerifiedVerification(0, 50, undefined, 'pc-autofill'); await api.getVerifiedVerification(0, 50, undefined, 'pc-autofill');
  assert.equal(h.counts().reads - before, 4);
});
