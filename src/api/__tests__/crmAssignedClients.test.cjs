const { getApiErrorMessage } = require('../../screens/salesTeam/__tests__/loadTs.cjs').loadTs('src/api/apiErrorMessage.ts');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function api(fetchResponse) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../crmAssignment.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const imports = name => name.includes('SecureStorageService')
    ? { SecureStorageService: { getToken: async () => 'test-session' } }
    : { getApiErrorMessage, requestWithSessionRefresh: async (token, callback) => callback(token) };
  new Function('require', 'exports', 'fetch', source)(imports, exports, fetchResponse);
  return exports.crmAssignmentApi;
}

const client = (clientCode, salesPersonCode, createdBySalesPersonCode) => ({
  clientCode,
  clientName: `Client ${clientCode}`,
  salesPersonCode,
  salesPersonName: salesPersonCode ? `Employee ${salesPersonCode}` : undefined,
  createdBySalesPersonCode,
});

test('PC verification directory reads roles and all employee pages from the meeting backend; CRM keeps its own host',async()=>{
 const calls=[],published=[];
 const meetingBase=process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';
 const crmBase='https://blueant-crm-erp.up.railway.app/api';
 const service=api(async(url,init)=>{
  calls.push([url,init]);assert.equal(init.headers.Authorization,'Bearer test-session');
  const meetingHost=url.startsWith(meetingBase+'/');
  const data=url.endsWith('/roles')?[{id:7,roleCode:'RELATIONSHIP_MANAGER'},{id:8,roleCode:'SALES_COORDINATOR'}]
   :(()=>{const body=JSON.parse(init.body);return{content:[{id:body.roleId*10+body.page,fullName:'Employee '+body.roleId,
    employeeCode:(meetingHost?'MEETING-':'CRM-')+body.roleId+'-'+body.page}],totalPages:2};})();
  return{ok:true,status:200,json:async()=>({success:true,data})};
 });
 const pc=await service.getVerificationTargets(targets=>published.push(...targets));
 assert.equal(pc.length,4);assert.equal(published.length,4);
 assert.ok(pc.every(target=>target.employeeCode.startsWith('MEETING-')));
 assert.ok(calls.every(([url])=>url.startsWith(meetingBase+'/')));
 assert.equal(calls.filter(([url])=>url.endsWith('/users/search')).length,4);
 calls.length=0;
 const crm=await service.getTargets();
 assert.ok(crm.every(target=>target.employeeCode.startsWith('CRM-')));
 assert.ok(calls.every(([url])=>url.startsWith(crmBase+'/')));
 const screen=fs.readFileSync('src/screens/SalesCoordinatorScreen.tsx','utf8');
 const directory=screen.slice(screen.indexOf('  const loadVerifiedEmployeeDirectory ='),screen.indexOf('  const verifiedLeadSearch ='));
 assert.match(directory,/crmAssignmentApi\.getVerificationTargets\(/);
 assert.doesNotMatch(directory,/crmAssignmentApi\.getTargets\(/);
});

test('CRM update uses PUT with numeric client ID, accepts raw ClientResponse and surfaces failed envelopes',async()=>{
 const calls=[];
 const service=api(async(url,init)=>{calls.push([url,init]);return{ok:true,status:200,json:async()=>({id:7,clientCode:'C7',city:'Delhi'})};});
 assert.equal((await service.updateClientProfile(7,{city:'Delhi'})).city,'Delhi');
 assert.equal(calls[0][0],'https://blueant-crm-erp.up.railway.app/api/v1/clients/7');assert.equal(calls[0][1].method,'PUT');assert.deepEqual(JSON.parse(calls[0][1].body),{city:'Delhi'});
 const failed=api(async()=>({ok:true,status:200,json:async()=>({success:false,message:'Not updated',data:{id:7}})}));
 await assert.rejects(failed.updateClientProfile(7,{}),/Not updated/);
});

test('family client search returns all client records, including unassigned clients, on the family API host',async()=>{
 const calls=[];
 const service=api(async url=>{calls.push(url);return{ok:true,status:200,json:async()=>({content:[{id:1,clientCode:'C1',clientName:'Unassigned'}],number:2,totalPages:3})};});
 const result=await service.getFamilyClientsPage(2);
 assert.equal(result.content[0].clientName,'Unassigned');
 assert.equal(calls[0],`${process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api'}/v1/clients?page=2&size=100`);
});

test('family removal uses DELETE with client ID and optional reason, returning refreshed family data',async()=>{
 const calls=[];
 const service=api(async(url,init)=>{calls.push([url,init]);return{ok:true,status:200,json:async()=>({success:true,data:{familyCode:'F/1',familyHeadClientId:1,members:[{clientId:1}]}})};});
 const family=await service.removeFamilyMember('F/1',2834,'  Added by mistake  ');
 assert.equal(calls[0][0],`${process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api'}/v1/client-families/F%2F1/members/2834`);
 assert.equal(calls[0][1].method,'DELETE');assert.deepEqual(JSON.parse(calls[0][1].body),{reason:'Added by mistake'});
 assert.equal(family.members.length,1);assert.equal(family.familyHeadClientId,1);
 await service.removeFamilyMember('F1',2);assert.equal(calls[1][1].body,undefined);
 assert.ok(calls.every(([url])=>url.includes('/client-families/')&&url.includes('/members/')));
});
test('family removal preserves backend errors and rejects invalid identities without sending a request',async()=>{
 let calls=0;
 const service=api(async()=>{calls++;return{ok:false,status:409,json:async()=>({success:false,message:'Change the head before removing this member'})};});
 await assert.rejects(service.removeFamilyMember('F1',1),/Change the head/);
 assert.throws(()=>service.removeFamilyMember('F1',NaN),/valid client ID/);
 assert.throws(()=>service.removeFamilyMember('',1),/Family code/);
 assert.equal(calls,1);
});

test('CRM assigned clients read all 28 Spring Page pages and exclude unassigned records', async () => {
  const calls = [];
  const clientApi = api(async (url, init) => {
    calls.push(url);
    assert.ok(url.startsWith('https://blueant-crm-erp.up.railway.app/api/v1/clients?'));
    assert.ok(init.headers.Authorization);
    const pageNumber = Number(new URL(url).searchParams.get('page'));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        content: [
          client(`C${pageNumber}`, `EMP${pageNumber}`, 'CRM01'),
          client(`UNASSIGNED${pageNumber}`, undefined, 'CRM01'),
        ],
        totalElements: 2741,
        totalPages: 28,
        number: pageNumber,
        size: 100,
        numberOfElements: 2,
      }),
    };
  });

  const clients = await clientApi.getAssignedClients();
  assert.equal(calls.length, 28);
  assert.deepEqual(calls.map(url => Number(new URL(url).searchParams.get('page'))), Array.from({ length: 28 }, (_, index) => index));
  assert.equal(clients.length, 28);
  assert.equal(clients[0].salesPersonCode, 'EMP0');
  assert.equal(clients.some(record => record.clientCode.startsWith('UNASSIGNED')), false);
});

test('CRM Assigned Clients still accepts the existing success/data envelope', async () => {
  const clientApi = api(async url => {
    const pageNumber = Number(new URL(url).searchParams.get('page'));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          content: [client(`C${pageNumber}`, undefined, undefined), {
            clientCode: 'LEGACY',
            assignedSalesPersonCode: 'LEGACY01',
            assignedSalesPersonName: 'Legacy Employee',
          }],
          totalPages: 1,
          number: pageNumber,
        },
      }),
    };
  });

  const clients = await clientApi.getAssignedClients();
  assert.deepEqual(clients.map(record => record.clientCode), ['LEGACY']);
});

test('CRM Assigned Clients rejects malformed page responses', async () => {
  const malformedResponses = [
    { content: [client('C1', 'EMP1')], number: 0 },
    { content: 'not-an-array', totalPages: 1, number: 0 },
    { content: [null], totalPages: 1, number: 0 },
  ];
  for (const body of malformedResponses) {
    const clientApi = api(async () => ({
      ok: true,
      status: 200,
      json: async () => body,
    }));
    await assert.rejects(clientApi.getAssignedClients(), /CRM response format is invalid/);
  }
});

test('CRM employee directory returns RM and SC names with their roles', async () => {
  const requestedUrls = [];
  const clientApi = api(async (url, init) => {
    requestedUrls.push(url);
    if (url.endsWith('/v1/roles')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: [
            { id: 11, roleCode: 'RELATIONSHIP_MANAGER' },
            { id: 12, roleCode: 'SALES_COORDINATOR' },
          ],
        }),
      };
    }

    const requestBody = JSON.parse(init.body);
    const isManager = requestBody.roleId === 11;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          content: [{
            id: isManager ? 101 : 202,
            employeeCode: isManager ? 'RM101' : 'SC202',
            fullName: isManager ? 'Riya Manager' : 'Sam Coordinator',
          }],
          totalPages: 1,
        },
      }),
    };
  });

  assert.deepEqual(await clientApi.getTargets(), [
    { id: 101, employeeCode: 'RM101', fullName: 'Riya Manager', role: 'RELATIONSHIP_MANAGER' },
    { id: 202, employeeCode: 'SC202', fullName: 'Sam Coordinator', role: 'SALES_COORDINATOR' },
  ]);
  assert.ok(requestedUrls.every(url => url.startsWith('https://blueant-crm-erp.up.railway.app/api/')));
});

test('CRM employee directory publishes first-page RM names before other roles and RM pages finish', async () => {
  let releaseRmPage, releaseScPage;
  const rmPage = new Promise(resolve => { releaseRmPage = resolve; });
  const scPage = new Promise(resolve => { releaseScPage = resolve; });
  const service = api(async (url, init) => {
    if (url.endsWith('/v1/roles')) return {
      ok: true, status: 200,
      json: async () => ({ success: true, data: [
        { id: 11, roleCode: 'RELATIONSHIP_MANAGER' },
        { id: 12, roleCode: 'SALES_COORDINATOR' },
      ] }),
    };
    const body = JSON.parse(init.body);
    const isManager = body.roleId === 11;
    if (isManager && body.page === 0) return {
      ok: true, status: 200,
      json: async () => ({ success: true, data: {
        content: [{ id: 101, employeeCode: 'RM101', fullName: 'Riya Manager' }],
        totalPages: 2,
      } }),
    };
    return isManager ? rmPage : scPage;
  });
  const published = [];
  let settled = false;
  const pending = service.getTargets(targets => published.push(...targets)).finally(() => { settled = true; });
  for (let attempt = 0; attempt < 10 && !published.length; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepEqual(published.map(target => target.fullName), ['Riya Manager']);
  assert.equal(settled, false, 'RM names are published before SC and later RM pages finish');
  const response = (employeeCode, fullName) => ({
    ok: true, status: 200,
    json: async () => ({ success: true, data: { content: [{ id: 202, employeeCode, fullName }], totalPages: 1 } }),
  });
  releaseRmPage(response('RM102', 'Raman Manager'));
  releaseScPage(response('SC202', 'Sam Coordinator'));
  const targets = await pending;
  assert.deepEqual(targets.map(target => target.fullName), ['Riya Manager', 'Raman Manager', 'Sam Coordinator']);
});

test('CRM Assigned Clients reports genuine HTTP errors', async () => {
  const clientApi = api(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ success: false, message: 'Access denied' }),
  }));
  await assert.rejects(clientApi.getAssignedClients(), /Access denied/);
});

test('Assigned client employee filters receive the assigned salesperson, not the creator', () => {
  const screen = fs.readFileSync(path.join(__dirname, '../../screens/CrmOnboardingScreen.tsx'), 'utf8');
  assert.ok(screen.includes("salesPersonEmployeeCode: client.salesPersonCode ?? client.assignedSalesPersonCode ?? ''"));
  assert.ok(screen.includes('assignedEmployeeName: client.salesPersonName ?? client.assignedSalesPersonName'));
  assert.equal(screen.includes('salesPersonEmployeeCode: client.createdBySalesPersonCode'), false);
});

test('other CRM requests retain the configured API host and response envelope', async () => {
  let requestedUrl;
  const clientApi = api(async url => {
    requestedUrl = url;
    return { ok: true, status: 200, json: async () => ({ success: true, data: { content: [], totalPages: 1 } }) };
  });
  await clientApi.findClientByMobile('9999999999');
  assert.ok(requestedUrl.startsWith(`${process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api'}/v1/clients?`));
});

const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
const tick = () => new Promise(resolve => setImmediate(resolve));
const pageResponse = (page, totalPages = 6) => ({ ok: true, status: 200, json: async () => ({ content: [client('C' + page, 'RM1')], totalPages, number: page }) });

test('CRM clients publish first and out-of-order pages immediately with at most three later pages in flight', async () => {
 const requests = [], snapshots = [];
 let active = 0, peak = 0;
 const clientApi = api(async url => {
  const page = Number(new URL(url).searchParams.get('page'));
  if (!page) return pageResponse(0);
  const pending = deferred(); requests.push({ page, ...pending });
  active++; peak = Math.max(peak, active);
  const result = await pending.promise; active--; return result;
 });
 const read = clientApi.getAssignedClients({ onPage: records => snapshots.push(records.map(row => row.clientCode)) });
 await tick();
 assert.deepEqual(snapshots, [['C0']]); assert.equal(requests.length, 3);
 requests.find(row => row.page === 2).resolve(pageResponse(2));
 await tick(); assert.deepEqual(snapshots.at(-1), ['C0','C2']);
 for (let i = 0; i < requests.length; i++) { requests[i].resolve(pageResponse(requests[i].page)); await tick(); }
 assert.equal((await read).length, 6); assert.equal(peak, 3);
});

test('CRM clients preserve already published pages when a later page fails', async () => {
 const snapshots = [];
 const clientApi = api(async url => Number(new URL(url).searchParams.get('page')) === 0 ? pageResponse(0, 2)
  : { ok: false, status: 503, json: async () => ({ success: false, message: 'Server busy' }) });
 await assert.rejects(clientApi.getAssignedClients({ onPage: rows => snapshots.push(rows) }), /Server busy/);
 assert.equal(snapshots[0][0].clientCode, 'C0');
});

test('cancelled CRM client loads suppress late page publication and stop scheduling pages', async () => {
 const pending = [], snapshots = []; let valid = true;
 const clientApi = api(async url => {
  const page = Number(new URL(url).searchParams.get('page'));
  if (!page) return pageResponse(0);
  const response = deferred(); pending.push({ page, ...response }); return response.promise;
 });
 const read = clientApi.getAssignedClients({ valid: () => valid, onPage: rows => snapshots.push(rows) });
 await tick(); valid = false;
 pending.forEach(row => row.resolve(pageResponse(row.page)));
 assert.deepEqual(await read, []); assert.equal(snapshots.length, 1); assert.equal(pending.length, 3);
});

test('CRM single-page endpoint requests exactly the requested 100-record page',async()=>{
 const calls=[];
 const clientApi=api(async url=>{calls.push(url);return pageResponse(12,28);});
 const result=await clientApi.getAssignedClientsPage(12);
 assert.equal(calls.length,1);
 const params=new URL(calls[0]).searchParams;
 assert.equal(params.get('page'),'12');assert.equal(params.get('size'),'100');
 assert.equal(result.number,12);
});

test('CRM client detail reads use the CRM host and preserve genuine permission errors', async () => {
 const calls=[];
 const clientApi=api(async url=>{calls.push(url);return {ok:true,status:200,json:async()=>({success:true,data:url.includes('/profile')?{clientCode:'C1',panNumber:'ABCDE1234F'}:[{meetingCode:'M1'}]})};});
 assert.equal((await clientApi.getAssignedClientProfile('C1')).panNumber,'ABCDE1234F');
 assert.equal((await clientApi.getAssignedClientHistory('C1'))[0].meetingCode,'M1');
 assert.ok(calls.every(url=>url.startsWith('https://blueant-crm-erp.up.railway.app/api/')));
 const denied=api(async()=>({ok:false,status:403,json:async()=>({success:false,message:'Access Denied'})}));
 await assert.rejects(denied.getAssignedClientProfile('C1'),/Access Denied/);
});


test('Verified name-search directory uses existing authenticated clients pagination and accepts raw/wrapped pages', async () => {
  const controller=new AbortController(),calls=[];
  const service=api(async(url,init)=>{calls.push([url,init]);const data={content:[{id:1,clientCode:'C1',clientName:'Arpit'}],totalPages:1};return{ok:true,status:200,json:async()=>calls.length===1?data:{success:true,data}};});
  assert.equal((await service.getVerifiedSearchClientsPage(0,500,controller.signal)).content[0].clientCode,'C1');
  assert.equal((await service.getVerifiedSearchClientsPage(1,500,controller.signal)).content.length,1);
  assert.equal(calls[0][0],`${process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api'}/v1/clients?page=0&size=500`);
  assert.equal(calls[0][1].signal,controller.signal);assert.equal(calls[0][1].headers.Authorization,'Bearer test-session');
  const denied=api(async()=>({ok:false,status:403,json:async()=>({message:'Access Denied'})}));
  await assert.rejects(denied.getVerifiedSearchClientsPage(),/Access Denied/);
});
