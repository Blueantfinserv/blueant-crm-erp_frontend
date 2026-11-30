const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(relative, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, relative), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', compiled)(name => {
    assert.ok(name in dependencies, `Unexpected dependency ${name}`);
    return dependencies[name];
  }, exports);
  return exports;
}

test('created clients use scoped status filters, every page, and stable identity deduplication', async () => {
  const requests = [];
  const { ClientCreatedService } = load('../../../../../services/ClientCreatedService.ts', {
    '../api/leadSearch': { leadSearchApi: { search: async request => {
      requests.push(request);
      const status = request.filter.leadStatus;
      return { data: { totalPages: 2, content: [
        { leadId: status === 'CONVERTED' ? 1 : 2, assignedUserId: 7, leadStatus: status },
        { leadId: 10 + request.page, assignedUserId: 7, leadStatus: status },
        { leadId: 99, assignedUserId: 8, leadStatus: status },
        { leadId: 100, assignedUserId: 7, leadStatus: 'WORK_IN_PROGRESS' },
      ] } };
    } } },
  });
  const service = new ClientCreatedService();
  await service.loadClients(7, 'SM7');
  assert.equal(requests.length, 4);
  assert.ok(requests.every(request => request.filter.assignedUserId === 7));
  assert.deepEqual(requests.filter(request => request.filter.leadStatus === 'CONVERTED').map(request => request.page), [0, 1]);
  assert.deepEqual(service.getState().leads.map(lead => lead.leadId).sort((a, b) => a - b), [1, 2, 10, 11]);
  assert.equal(service.getState().error, null);
});

test('reset prevents a previous account response from repopulating the converted list', async () => {
  const resolveRequests = [];
  const { ClientCreatedService } = load('../../../../../services/ClientCreatedService.ts', {
    '../api/leadSearch': { leadSearchApi: { search: () => new Promise(resolve => resolveRequests.push(resolve)) } },
  });
  const service = new ClientCreatedService();
  const loading = service.loadClients(7);
  service.reset();
  resolveRequests.forEach(resolve => resolve({ data: { content: [{ leadId: 1, assignedUserId: 7, leadStatus: 'CONVERTED' }], totalPages: 1 } }));
  await loading;
  assert.deepEqual(service.getState(), { leads: [], isLoading: false, error: null });
});

test('conversion date uses matching conversion history rather than assignment or PC verification date', () => {
  const { getClientConversionDate } = load('../clientConversionDate.ts');
  const lead = { leadId: 1, leadCode: 'L1', assignmentDate: '2026-01-01' };
  const records = [
    { leadId: 1, leadCode: 'L1', leadStatus: 'CONVERTED_CLIENT', meetingDate: '2026-11-20', meetingVerificationDate: '2026-11-25' },
    { leadId: 2, leadCode: 'L1', leadStatus: 'CONVERTED_CLIENT', meetingDate: '2026-11-29' },
    { leadId: 1, leadStatus: 'WORK_IN_PROGRESS', meetingDate: '2026-11-30' },
  ];
  assert.equal(getClientConversionDate(lead, records), '2026-11-20');
  assert.equal(getClientConversionDate({ leadCode: 'L1' }, records.slice(0, 1)), '2026-11-20');
  assert.equal(getClientConversionDate(lead, []), undefined);
  assert.equal(getClientConversionDate({ ...lead, audit: { updatedAt: '2026-11-22' } }, []), '2026-11-22');
  assert.equal(getClientConversionDate(lead, [{ ...records[0], workflowUpdatedAt: '2026-11-21' }]), '2026-11-21');
});
