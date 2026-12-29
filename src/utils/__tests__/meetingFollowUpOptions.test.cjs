const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../../screens/salesTeam/__tests__/loadTs.cjs');
const { getMeetingFollowUpOptions } = loadTs('src/utils/meetingFollowUpOptions.ts');

test('two-month follow-up clamps to the backend calendar-month limit', () => {
  const options = getMeetingFollowUpOptions(new Date(2026, 11, 29, 15, 45));
  assert.equal(options.find(option => option.label === 'After 1 Month').value, '2027-01-29');
  assert.equal(options.find(option => option.label === 'After 2 months').value, '2027-02-28');
});

test('month-based follow-up clamps at short month ends, including leap years', () => {
  assert.equal(
    getMeetingFollowUpOptions(new Date(2027, 0, 31)).find(option => option.label === 'After 1 Month').value,
    '2027-02-28',
  );
  assert.equal(
    getMeetingFollowUpOptions(new Date(2028, 0, 31)).find(option => option.label === 'After 1 Month').value,
    '2028-02-29',
  );
});
