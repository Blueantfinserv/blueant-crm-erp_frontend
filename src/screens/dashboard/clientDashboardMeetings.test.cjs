const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, 'clientDashboardMeetings.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loader = (read, readLeads = async () => ({ data: { content: [], totalPages: 1 } })) => {
  const exports = {};
  new Function('require', 'exports', source)(name => name === '../../api/meeting' ? { meetingApi: { search: readLeads } } : { clientMeetingApi: { searchVerifications: read } }, exports);
  return exports.loadDashboardMeetings;
};
test('bulk dashboard reads every page with at most three concurrent page workers and scopes records locally', async () => {
  let active = 0, peak = 0;
  const calls = [];
  const load = loader(async (criteria, page, size, signal) => {
    assert.deepEqual(criteria, { employeeCode: 'RM1' }); assert.equal(size, 100); assert.ok(signal);
    calls.push(page); peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve)); active--;
    return { totalPages: 8, content: [
      { meetingCode: `M${page}`, assignedEmployeeCode: 'RM1', newMeetingDate: '2026-12-03', nextFollowupDate: '2026-12-04' },
      { meetingCode: `OTHER${page}`, assignedEmployeeCode: 'SC2' },
    ] };
  });
  const records = await load('RM1', new AbortController().signal);
  assert.equal(records.length, 8); assert.equal(new Set(calls).size, 8); assert.ok(peak <= 3);
  assert.ok(records.every(record => record.assignedEmployeeCode === 'RM1' && record.meetingDate === '2026-12-03' && record.nextPlanDate === '2026-12-04'));
});

test('RM lead meetings are paginated, employee scoped, and included alongside client meetings', async () => {
  const calls = [];
  const load = loader(async () => ({ content: [{ meetingCode: 'C1', clientCode: 'C', assignedEmployeeCode: 'RM1', createdAt: '2026-12-18T10:20:30', verifiedAt: '2026-12-18T12:30:40' }] }),
    async (filter, page, size, signal) => {
      assert.deepEqual(filter, { employeeCodes: ['RM1'] });
      assert.equal(size, 100); assert.ok(signal);
      calls.push(page);
      return { data: { totalPages: 2, content: [
        { meetingCode: `L${page}`, leadId: 42, employeeCode: 'RM1', meetingConducted: 'CONDUCTED', meetingDate: '2026-12-18', updatedAt: '2026-12-18T11:22:33', verifiedAt: '2026-12-18T14:55:00' },
        { meetingCode: 'OTHER', employeeCode: 'SC2', leadId: 9 },
      ] } };
    });
  const records = await load('RM1', new AbortController().signal);
  assert.deepEqual(calls, [0, 1]);
  assert.equal(records.length, 3);
  assert.equal(records[1].clientCode, 'lead:42');
  assert.equal(records[1].assignedEmployeeCode, 'RM1');
  assert.equal(records[1].meetingDate, '2026-12-18');
  assert.equal(records[0].createdAt, '2026-12-18T10:20:30');
  assert.equal(records[0].verifiedAt, '2026-12-18T12:30:40');
  assert.equal(records[1].updatedAt, '2026-12-18T11:22:33');
  assert.equal(records[1].verifiedAt, '2026-12-18T14:55:00');
});

test('lead meeting failures fail the combined read instead of displaying client-only zero totals', async () => {
  const load = loader(async () => ({ content: [] }), async () => { throw Error('Lead API unavailable'); });
  await assert.rejects(load('RM1', new AbortController().signal), /Lead API unavailable/);
});
test('missing pages fail instead of presenting partial or zero meeting counts', async () => {
  const load = loader(async (_criteria, page) => page === 0 ? { content: [], totalPages: 2 } : {});
  await assert.rejects(load('RM1', new AbortController().signal), /incomplete/);
});
test('totalElements supplies pagination when totalPages is omitted', async () => {
  const pages = [];
  const load = loader(async (_criteria, page) => { pages.push(page); return { content: [], totalElements: 205 }; });
  await load('RM1', new AbortController().signal);
  assert.deepEqual(pages.sort(), [0, 1, 2]);
});
