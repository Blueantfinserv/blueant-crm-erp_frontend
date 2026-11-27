const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const output = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/verifiedMeetingSearch.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exported = {}; new Function('exports', output)(exported);
const create = exported.createVerifiedMeetingSearch;

test('keyword matching retains employee name, code, role and authoritative backend matches for exports and search', () => {
  const row = { clientName: 'Alice', mobileNumber: '9999999999', employeeName: 'Vikram Aggarwal', employeeCode: 'VA0607', employeeRole: 'RM' };
  for (const query of ['Vikram', 'VA0607', 'RM']) assert.equal(exported.matchesVerifiedMeetingSearch(row, query), true);
  assert.equal(exported.matchesVerifiedMeetingSearch({ ...row, backendMatchedKeyword: 'Backend-only match' }, 'backend-only MATCH'), true);
  assert.equal(exported.matchesVerifiedMeetingSearch(row, 'unrelated'), false);
});
const flush = () => new Promise(done => setImmediate(done));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
function fixture({ block, failClients = false } = {}) {
  let scope = 'A', clientsFailed = failClients;
  const calls = { clients: [], verifications: [], histories: [] };
  const clients = Array.from({ length: 3300 }, (_,i) => ({ id: i, clientCode: 'C'+i, clientName: i === 3299 ? 'Dr. Arpit Jain' : 'Person '+i, mobileNumber: '9000'+i }));
  const verifications = clients.map(client => ({ meetingCode: 'M'+client.id, verificationStatus: 'VERIFIED', remarks: 'PC note', blueantAppUsed: 'YES' }));
  const helper = create({ scope: () => scope,
    clients: async(page,size,signal) => { calls.clients.push([page,size]); if (block && page === 0) await block.promise; if (clientsFailed) throw Object.assign(Error('Forbidden'),{status:403}); return {content: clients.slice(page*size,(page+1)*size),totalPages:Math.ceil(clients.length/size)}; },
    verifications: async(page,size) => { calls.verifications.push([page,size]); return {content:verifications.slice(page*size,(page+1)*size),totalPages:Math.ceil(verifications.length/size)}; },
    history: async(code,signal) => { calls.histories.push(code); const client = clients.find(client => client.clientCode === code); return [{ meetingCode:'M'+client.id, clientCode:code, clientId:client.id, clientName:client.clientName, remarks:'RM note' }, { meetingCode:'unverified',clientCode:code }]; },
    record: (meeting, verification) => ({ ...meeting, ...verification, isClientMeeting:true }),
  });
  return { helper,calls,clients,verifications,changeScope:()=>{scope='B';},allow:()=>{clientsFailed=false;} };
}

test('searching 3300 clients uses lightweight list indexes and one matching client history, never 3300 detail reads', async () => {
  const h=fixture(); const rows=await h.helper.search('Arpit Jain');
  assert.equal(rows.length,1); assert.equal(rows[0].meetingCode,'M3299');
  assert.equal(h.calls.clients.length,7); assert.equal(h.calls.verifications.length,7);
  assert.deepEqual(h.calls.histories,['C3299']); assert.ok(h.calls.clients.every(call=>call[1]===500));
  await h.helper.search('arpit'); assert.equal(h.calls.clients.length,7); assert.equal(h.calls.verifications.length,7); assert.equal(h.calls.histories.length,1);
  console.log('3300-client search: 14 lightweight page reads + 1 matching history; repeat search: 0 new reads');
});

test('mobile/name searches use stable client codes and exclude rejected, unrelated and conflicting histories', async () => {
  const h=fixture(); h.clients[0].mobileNumber=h.clients[3299].mobileNumber;
  h.verifications[0].verificationStatus='REJECTED';
  h.clients[3299].mobileNumber='+1 (900) 032-99';
  const rows=await h.helper.search('900-032-99');
  assert.deepEqual(rows.map(row=>row.meetingCode),['M3299']);
  assert.deepEqual(h.calls.histories.sort(),['C0','C3299']);
});

test('broad searches join directly linked verified rows without loading a meeting history per client', async () => {
  const h=fixture();
  for (let index = 0; index < h.verifications.length; index++) {
    h.verifications[index].clientCode = h.clients[index].clientCode;
    h.verifications[index].clientId = h.clients[index].id;
  }
  const rows=await h.helper.search('Person');
  assert.equal(rows.length,3299);
  assert.equal(h.calls.histories.length,0);
  assert.equal(rows[0].clientCode,'C0');
  assert.equal(rows.at(-1).clientCode,'C3298');
});

test('multiple keystroke consumers reuse an in-flight index and cancelled queries cannot publish stale matches', async () => {
  const blocked=deferred(),h=fixture({block:blocked}),controller=new AbortController();
  const first=h.helper.search('Arpit',controller.signal); await flush(); controller.abort();
  const second=h.helper.search('Arpit Jain'); blocked.resolve();
  await assert.rejects(first,error=>error.name==='AbortError'); assert.equal((await second).length,1);
  assert.equal(h.calls.clients.length,7); assert.equal(h.calls.verifications.length,7); assert.deepEqual(h.calls.histories,['C3299']);
});

test('logout/account switch/manual clear invalidate the index and matched-client history cache', async () => {
  const h=fixture(); await h.helper.search('Arpit'); h.changeScope(); await h.helper.search('Arpit');
  assert.equal(h.calls.histories.length,2); h.helper.clear(); await h.helper.search('Arpit'); assert.equal(h.calls.histories.length,3);
});

test('directory authorization failure is reported as unknown/error, never as an empty successful search', async () => {
  const h=fixture({failClients:true}); await assert.rejects(h.helper.search('Arpit'),/Forbidden/);
  assert.equal(h.calls.histories.length,0); h.allow(); assert.equal((await h.helper.search('Arpit')).length,1);
});

test('missing stable client identity never triggers name/mobile-only history matching', async () => {
  const h=fixture(); delete h.clients[3299].clientCode;
  assert.deepEqual(await h.helper.search('Arpit'),[]); assert.equal(h.calls.histories.length,0);
});


test('verified search keeps keystrokes local, debounces a complete query, and applies clear immediately', () => {
  const source=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8').replace(/\r\n/g,'\n');
  const controls=source.slice(source.indexOf('const VerifiedMeetingSearchControls'),source.indexOf('export function SalesCoordinatorScreen'));
  assert.ok(controls.includes('const [draft, setDraft] = useState(value)'));
  assert.ok(controls.includes('setTimeout(() => onSearch(draft), 280)'));
  assert.ok(controls.includes("if (!next.trim()) onSearch('')"));
  assert.ok(!source.includes('const [responseSearch, setResponseSearch]'));
  assert.ok(source.includes('const verifiedListBusy = tab === \'responses\' && !verifiedLoading && !contentError && verifiedSearching'));
});
