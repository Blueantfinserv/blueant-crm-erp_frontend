const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../../meetingStatusListUtils.ts'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const helpers = {};
new Function('require', 'exports', output)((name) => {
  throw new Error(`Unexpected dependency: ${name}`);
}, helpers);

const items = Array.from({ length: 23 }, (_, index) => ({
  id: `L-${index + 1}`,
  primaryText: `Client ${index + 1}`,
  secondaryText: 'WORK_IN_PROGRESS',
  mobileNumber: `+91 98765 432${String(index).padStart(2, '0')}`,
  dateLabel: '0 valid meetings',
  period: 'lastMonth',
}));

test('meeting status list paginates results and clamps a stale page', () => {
  const first = helpers.paginateMeetingStatusListItems(items, 0);
  assert.deepEqual([first.items.length, first.start, first.end, first.currentPage, first.totalPages], [10, 1, 10, 0, 3]);
  const last = helpers.paginateMeetingStatusListItems(items, 99);
  assert.deepEqual([last.items.length, last.start, last.end, last.currentPage, last.totalPages], [3, 21, 23, 2, 3]);
  const empty = helpers.paginateMeetingStatusListItems([], 0);
  assert.deepEqual([empty.items.length, empty.start, empty.end, empty.currentPage, empty.totalPages], [0, 0, 0, 0, 1]);
});
