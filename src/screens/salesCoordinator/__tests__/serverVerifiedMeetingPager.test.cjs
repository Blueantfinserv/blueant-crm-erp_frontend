const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const modules = new Map();
function load(file) {
  file = path.resolve(__dirname, '../', file);
  if (modules.has(file)) return modules.get(file);
  const ex = {}; modules.set(file, ex);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function('require', 'exports', js)(name => load(name + '.ts'), ex);
  return ex;
}
const { buildVerifiedSearchPlan } = load('serverVerifiedFilters.ts');
const { createServerVerifiedMeetingPager: create } = load('serverVerifiedMeetingPager.ts');
const employees = [{ employeeCode: 'RM1', fullName: 'Rajat Gupta' }, { employeeCode: 'SC1', fullName: 'Divya Gupta' }];
const pageOf = (rows, page, size) => ({ content: rows.slice(page * size, (page + 1) * size),
  pageNumber: page, pageSize: size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) });
const rows = (prefix, count) => Array.from({ length: count }, (_, id) => ({ meetingCode: prefix + id, clientName: 'Backend result ' + id }));
function fixture(prospects = rows('P', 130), clients = rows('C', 125), actualSize = 100) {
  const calls = []; let scope = 'A';
  const pager = create({ scope: () => scope, directory: async () => employees,
    prospects: async (body, page, size, signal, sort) => { calls.push({ source: 'prospect', body, page, size, sort, signal }); return pageOf(prospects, page, actualSize); },
    clients: async (body, page, size, signal, sort) => { calls.push({ source: 'client', body, page, size, sort, signal }); return pageOf(clients, page, actualSize); },
    mapProspect: record => ({ ...record, isClientMeeting: false }),
    mapClients: async entries => entries.map(record => ({ ...record, isClientMeeting: true })),
  });
  return { pager, calls, setScope: value => { scope = value; } };
}

test('all selected filters are backend body fields with OR arrays and distinct source contracts', async () => {
  const plan = await buildVerifiedSearchPlan({ search: ' phone 123 ', clientFilters: {
    employeeName: 'Rajat Gupta|Divya Gupta', employeeRole: 'SALES_MANAGER|RM|SC',
    aloneWith: 'Self|Someone', meetingConducted: 'CONDUCTED|NOT_CONDUCTED',
    meetingDate: 'range:2026-12-01,2026-12-04', meetingTitle: 'Intro Meeting|Client Meeting',
  } }, async () => employees);
  for (const body of [plan.prospect, plan.client]) {
    assert.equal(body.keyword, 'phone 123');
    assert.deepEqual(body.verificationStatuses, ['VERIFIED']);
    assert.equal(body.verificationStatus, undefined);
    assert.deepEqual(body.employeeCodes, ['RM1', 'SC1']);
    assert.deepEqual(body.employeeRoles, ['SM', 'RM', 'SC']);
    assert.deepEqual(body.aloneWith, ['SELF', 'SOMEONE']);
    assert.deepEqual(body.meetingConducted, ['CONDUCTED', 'NOT_CONDUCTED']);
    assert.equal(body.fromDate, '2026-12-01'); assert.equal(body.toDate, '2026-12-04');
  }
  assert.deepEqual(plan.prospect.meetingTitles, ['Intro Meeting']);
  assert.equal(plan.client.meetingTitles, undefined);
  const typed = await buildVerifiedSearchPlan({ clientFilters: { employeeName: 'Legacy Name' } }, async () => []);
  assert.equal(typed.prospect.salesPersonName, 'Legacy Name'); assert.equal(typed.client.employeeName, 'Legacy Name');
  await assert.rejects(buildVerifiedSearchPlan({ clientFilters: { employeeName: 'Unknown|Other' } }, async () => []), /directory/);
});

test('first page uses two filtered requests, honors backend matches and never crawls 10,000 records', async () => {
  const h = fixture(rows('P', 5000), rows('C', 5000));
  const signal = new AbortController().signal;
  const result = await h.pager.getPage(0, signal, undefined, { search: 'backend-only match', clientFilters: { employeeRole: 'SC', aloneWith: 'Someone' } });
  assert.equal(result.total, 10000); assert.equal(result.totalPages, 100); assert.equal(result.records.length, 100);
  assert.equal(h.calls.length, 2);
  assert.ok(h.calls.every(call => call.page === 0 && call.size === 100 && call.body.keyword === 'backend-only match'
    && call.signal === signal && call.sort.join() === 'id,desc'));
  assert.equal(result.records[0].clientName, 'Backend result 0', 'no frontend keyword or role predicate removes server matches');
});

test('cross-source boundary pagination fetches only needed pages and uses backend totals', async () => {
  const h = fixture();
  const first = await h.pager.getPage(0), second = await h.pager.getPage(1), last = await h.pager.getPage(2);
  assert.equal(first.total, 255); assert.equal(second.records.length, 100); assert.equal(last.records.length, 55);
  assert.deepEqual(second.records.map(row => row.meetingCode), [...rows('P',130).slice(100).map(row=>row.meetingCode), ...rows('C',70).map(row=>row.meetingCode)]);
  assert.deepEqual(h.calls.map(call=>[call.source,call.page]), [['prospect',0],['client',0],['prospect',1],['client',1]]);
  await h.pager.getPage(2); assert.equal(h.calls.length, 4);
});

test('2,947 prospects plus 1,206 RM/SC client records remain 4,153 records across the source boundary', async () => {
  const h=fixture(rows('P',2947),rows('C',1206));
  const boundary=await h.pager.getPage(29);
  assert.equal(boundary.total,4153);assert.equal(boundary.totalPages,42);assert.equal(boundary.records.length,100);
  assert.equal(boundary.records.filter(row=>row.isClientMeeting).length,53);
  const last=await h.pager.getPage(41);
  assert.equal(last.records.length,53);assert.ok(last.records.every(row=>row.isClientMeeting));
  assert.ok(h.calls.every(call=>call.body.verificationStatuses.join()==='VERIFIED' && call.body.verificationStatus===undefined));
});

test('RM/SC filters reach both search APIs and client-only matching records remain visible', async () => {
  for(const role of ['RM','SC']){
    const h=fixture([],rows('C',106));
    const result=await h.pager.getPage(0,undefined,undefined,{clientFilters:{employeeRole:role}});
    assert.equal(result.total,106);assert.equal(result.records.length,100);
    assert.ok(result.records.every(record=>record.isClientMeeting));
    assert.ok(h.calls.every(call=>call.body.employeeRoles.join()===role));
  }
});

test('Client Meeting and prospect-title selections query only their own API', async () => {
  const clients = fixture();
  const clientPage = await clients.pager.getPage(0, undefined, undefined, { clientFilters: { meetingTitle: 'Client Meeting' } });
  assert.equal(clientPage.total,125); assert.ok(clients.calls.every(call=>call.source==='client'));
  const prospects = fixture();
  await prospects.pager.getPage(0, undefined, undefined, { clientFilters: { meetingTitle: '1st Meeting|2nd Meeting' } });
  assert.ok(prospects.calls.every(call=>call.source==='prospect'));
  assert.deepEqual(prospects.calls[0].body.meetingTitles,['1st Meeting','2nd Meeting']);
});

test('backend page-size caps are followed without losing or duplicating rows', async () => {
  const h = fixture(rows('P', 30), rows('C', 95), 25);
  const first = await h.pager.getPage(0), second = await h.pager.getPage(1);
  assert.equal(first.records.length,100); assert.equal(second.records.length,25);
  assert.equal(new Set([...first.records,...second.records].map(row=>row.meetingCode)).size,125);
});

test('new filters, manual clear and account changes do not reuse another query or session', async () => {
  const h=fixture(); await h.pager.getPage(0);
  await h.pager.getPage(0,undefined,undefined,{clientFilters:{aloneWith:'Self'}}); assert.equal(h.calls.length,4);
  h.pager.clear(); await h.pager.getPage(0); assert.equal(h.calls.length,6);
  h.setScope('B'); await h.pager.getPage(0); assert.equal(h.calls.length,8);
});

test('sync discards the old empty client response after the backend begins returning RM/SC records',async()=>{
  let backendReady=false,clientReads=0;
  const pager=create({scope:()=> 'A',directory:async()=>employees,
    prospects:async(_body,page,size)=>pageOf(rows('P',2947),page,size),
    clients:async(body,page,size)=>{clientReads++;assert.deepEqual(body.verificationStatuses,['VERIFIED']);
      return pageOf(backendReady?rows('C',1206):[],page,size);},
    mapProspect:record=>record,mapClients:async records=>records.map(record=>({...record,isClientMeeting:true})),
  });
  assert.equal((await pager.getPage(0)).total,2947);
  backendReady=true;
  pager.clear();
  assert.equal((await pager.getPage(0)).total,4153);
  const rm=await pager.getPage(0,undefined,undefined,{clientFilters:{meetingTitle:'Client Meeting',employeeRole:'RM'}});
  assert.equal(rm.total,1206);assert.equal(rm.records.length,100);assert.ok(rm.records.every(record=>record.isClientMeeting));
  assert.equal(clientReads,3);
});

test('cancelled or cleared requests never publish or cache late results', async () => {
  let release, reads=0;
  const blocked=new Promise(resolve=>{release=resolve;});
  const pager=create({scope:()=> 'A',directory:async()=>[],prospects:async()=>{reads++;await blocked;return pageOf(rows('P',1),0,100);},
    clients:async()=>pageOf([],0,100),mapProspect:row=>row,mapClients:async rows=>rows});
  const controller=new AbortController();let published=0;
  const pending=assert.rejects(pager.getPage(0,controller.signal,()=>published++),{name:'AbortError'});
  await new Promise(resolve=>setImmediate(resolve)); controller.abort(); pager.clear(); release(); await pending;
  assert.equal(published,0);await pager.getPage(0);assert.equal(reads,2);
});

test('missing pagination and failed pages remain errors rather than empty successful lists', async () => {
  const pager=create({scope:()=> 'A',directory:async()=>[],prospects:async()=>({content:[]}),clients:async()=>pageOf([],0,100),mapProspect:r=>r,mapClients:async r=>r});
  await assert.rejects(pager.getPage(0),/pagination is incomplete/);
});

test('explicit export fetches all backend-filtered pages and retains every matching record', async () => {
  const h=fixture(); const exported=await h.pager.exportMatches({clientFilters:{employeeName:'Rajat Gupta'}},new AbortController().signal,()=>{});
  assert.equal(exported.length,255);assert.equal(new Set(exported.map(row=>row.meetingCode)).size,255);
  assert.ok(h.calls.every(call=>call.body.employeeCodes[0]==='RM1'));
});

test('export invalidation cannot combine records from different refresh generations', async () => {
  const h=fixture(rows('P',310),[]);
  await assert.rejects(h.pager.exportMatches({},new AbortController().signal,message=>{
    if(message.includes('200 of')) h.pager.clear();
  }),{name:'AbortError'});
});
