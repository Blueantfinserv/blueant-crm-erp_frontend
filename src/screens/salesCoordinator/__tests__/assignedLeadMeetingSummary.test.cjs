const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const directory = path.resolve(__dirname, '..');
function load(name, modules = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(directory, name + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function('exports', 'require', code)(exports, name => modules[name]);
  return exports;
}
const { loadAssignedLeadMeetingSummaries: summarize, MEETING_SUMMARY_HEADERS } = load('assignedLeadMeetingSummary');
const now = new Date('2026-11-21T20:00:00Z'); // Nov 22 IST, Nov 21 UTC.
const lead = { leadId: 1, uniqueLeadId: 'L1', leadCode: 'CODE1', clientName: 'Client', mobileNumber: '123' };
const meeting = (code, date, status = 'COMPLETED', extra = {}) => ({ meetingCode: code, meetingDate: date, meetingStatus: status, ...extra });
const run = (records, detail = async () => { throw Error('Unnecessary detail request'); }) => summarize([lead], {
  getHistory: async id => { assert.equal(id, 'L1'); return { data: records }; }, getMeeting: detail,
}, undefined, now);

test('multiple meetings count all statuses, but last date excludes future and not-conducted meetings', async () => {
  assert.deepEqual(await run([
    meeting('old', '2026-10-01'), meeting('recent', '2026-11-18'),
    meeting('future', '2026-11-23'), meeting('scheduled', '2026-11-22', 'SCHEDULED'),
    meeting('cancelled', '2026-11-22', 'CANCELLED'),
    meeting('attempt', '2026-11-22', 'COMPLETED', { meetingConducted: 'NOT_CONDUCTED' }),
  ]), [[6, '2026-11-18', 'No']]);
});
test('zero meetings and no conducted meetings', async () => {
  assert.deepEqual(await run([]), [[0, '', 'Yes']]);
  assert.deepEqual(await run([meeting('scheduled', '2026-11-22', 'SCHEDULED')]), [[1, '', 'Yes']]);
  assert.deepEqual(await run([meeting('future', '2026-11-23')]), [[1, '', 'Yes']]);
});
test('IST calendar cutoff includes exactly 15 days, excludes 16 days', async () => {
  assert.deepEqual(await run([meeting('m', '2026-11-07')]), [[1, '2026-11-07', 'No']]);
  assert.deepEqual(await run([meeting('m', '2026-11-06')]), [[1, '2026-11-06', 'Yes']]);
  assert.deepEqual(await run([meeting('m', '2026-11-22')]), [[1, '2026-11-22', 'No']]);
});
test('deduplicates by either ID or code, including aliases bridged by a later record', async () => {
  assert.deepEqual(await run([
    meeting('A', '2026-11-18'), { id: 7, meetingStatus: 'COMPLETED', meetingDate: '2026-11-18' },
    meeting('A', '2026-11-18', 'COMPLETED', { id: 7 }),
    meeting('B', '2026-11-19', 'COMPLETED', { id: 8 }), meeting('B', '2026-11-19'),
  ]), [[2, '2026-11-19', 'No']]);
});
test('failed or malformed history is unknown, without aborting other leads', async () => {
  const rows = await summarize([lead, { leadId: 2 }, { leadId: 3 }], {
    getHistory: async id => { if (id === 'L1') throw Error('403'); return id === '2' ? {} : { data: [] }; },
    getMeeting: async () => { throw Error('Unexpected'); },
  }, undefined, now);
  assert.deepEqual(rows, [['Unknown', 'Unknown', 'Unknown'], ['Unknown', 'Unknown', 'Unknown'], [0, '', 'Yes']]);
});
test('rejects conflicting stable identities, missing identity, and identity-less meeting records', async () => {
  assert.deepEqual(await run([meeting('A', '2026-11-18', 'COMPLETED', { leadId: 2, mobileNumber: '123' })]), [['Unknown', 'Unknown', 'Unknown']]);
  assert.deepEqual(await run([meeting('A', '2026-11-18', 'COMPLETED', { leadCode: 'OTHER' })]), [['Unknown', 'Unknown', 'Unknown']]);
  assert.deepEqual(await run([{ meetingStatus: 'COMPLETED', meetingDate: '2026-11-18' }]), [['Unknown', 'Unknown', 'Unknown']]);
  assert.deepEqual(await summarize([{ mobileNumber: '123' }], { getHistory: () => { throw Error('Unexpected'); } }, undefined, now), [['Unknown', 'Unknown', 'Unknown']]);
});
test('enriches only incomplete status/date; failed details preserve known total', async () => {
  const calls = [];
  assert.deepEqual(await run([{ meetingCode: 'needs-detail' }, meeting('complete', '2026-11-18')], async code => {
    calls.push(code); return { data: meeting(code, '2026-11-20') };
  }), [[2, '2026-11-20', 'No']]);
  assert.deepEqual(calls, ['needs-detail']);
  assert.deepEqual(await run([{ meetingCode: 'denied' }]), [[1, 'Unknown', 'Unknown']]);
  assert.deepEqual(await run([meeting('invalid-date', '2026-02-30')]), [[1, 'Unknown', 'Unknown']]);
});
test('bounded concurrency and export-local deduplication of lead and detail requests', async () => {
  let active = 0, peak = 0, historyCalls = 0, detailCalls = 0;
  const request = async value => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 2));
    active--; return { data: value };
  };
  const leads = Array.from({ length: 20 }, (_, i) => ({ leadId: i, uniqueLeadId: `L${i}` }));
  // Same numeric lead under a second legacy identity must share the history request.
  leads.push({ leadId: 0, uniqueLeadId: 'ALIAS' });
  const progress = [];
  const rows = await summarize(leads, {
    getHistory: async () => { historyCalls++; return request([{ meetingCode: 'shared' }]); },
    getMeeting: async () => { detailCalls++; return request(meeting('shared', '2026-11-20')); },
  }, (done, total) => progress.push([done, total]), now);
  assert.equal(historyCalls, 20); assert.equal(detailCalls, 1);
  assert.ok(peak <= 4); assert.ok(peak > 1);
  assert.equal(rows.length, 21); assert.deepEqual(progress.at(-1), [21, 21]);
});
test('appends exactly three cells while retaining legacy row order, dedup and every original value', async () => {
  const legacy = load('assignedLeadExport', { './coordinatorUtils': { digitsOnly: x => String(x ?? '').replace(/\D/g, ''), timeText: () => '' } });
  const leads = [lead, { ...lead, assignedAt: '2026-11-20', clientName: 'Newest' }, { leadId: 2 }];
  const rows = legacy.assignedLeadExportRows(leads, [meeting('A', '2026-11-18', 'COMPLETED', { leadId: 1 })], [], []);
  const summaries = await summarize(leads, { getHistory: async id => ({ data: id === 'L1' ? [meeting('A', '2026-11-18')] : [] }) }, undefined, now);
  const extended = rows.map((row, i) => [...row, ...summaries[i]]);
  assert.equal(legacy.ASSIGNED_LEAD_EXPORT_HEADERS.length, 27);
  assert.deepEqual(MEETING_SUMMARY_HEADERS, ['Total Meetings', 'Last Meeting Date', 'No Meeting in Last 15 Days']);
  assert.equal([...legacy.ASSIGNED_LEAD_EXPORT_HEADERS, ...MEETING_SUMMARY_HEADERS].length, 30);
  extended.forEach((row, i) => { assert.equal(row.length, 30); assert.deepEqual(row.slice(0, 27), rows[i]); });
  assert.equal(extended[0][0], 'Newest'); assert.deepEqual(extended.map(row => row.slice(27)), [[1, '2026-11-18', 'No'], [0, '', 'Yes']]);
});
