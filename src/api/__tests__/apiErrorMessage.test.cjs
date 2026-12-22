const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { loadTs } = require('../../screens/salesTeam/__tests__/loadTs.cjs');
const errorMessages = loadTs('src/api/apiErrorMessage.ts');
const { getApiErrorMessage: message } = errorMessages;
const fallback = 'Request could not be completed.';

test('field maps expose the real validation reasons with frontend labels', () => {
  assert.equal(message({ message: 'Validation Failed', errors: { applicationMode: 'size must be between 0 and 50', email: 'must be a well-formed email address' } }, fallback),
    'Other Important Information: size must be between 0 and 50\nEmail: must be a well-formed email address');
  assert.equal(message({ details: { mobileNumber: ['must not be blank', 'must contain 10 digits'] } }, fallback), 'Mobile Number: must not be blank\nMobile Number: must contain 10 digits');
  assert.equal(message({ message: { applicationMode: 'must be at most 50 characters' } }, fallback), 'Other Important Information: must be at most 50 characters');
});
test('field-error arrays and nested error containers preserve every useful message', () => {
  assert.equal(message({ message: 'Validation Failed', fieldErrors: [
    { field: 'clientName', defaultMessage: 'must not be blank', rejectedValue: 'private value' },
    { fieldName: 'panNumber', errorMessage: 'Invalid PAN format' },
    { propertyPath: 'nominees[0].dateOfBirth', message: 'must be in the past' },
    { field: 'email', messages: ['Invalid email', 'Invalid email'] },
  ] }, fallback), 'Client Name: must not be blank\nPAN Number: Invalid PAN format\nNominees 1 · Date Of Birth: must be in the past\nEmail: Invalid email');
  assert.equal(message({ error: { errors: { meetingDate: 'must not be in the future' } } }, fallback), 'Meeting Date: must not be in the future');
  assert.equal(message({ data: { validationErrors: { nextPlanDate: 'is required' } } }, fallback), 'Next Plan Date: is required');
});
test('real backend reasons survive and missing details never fabricate a field error', () => {
  assert.equal(message({ message: 'Client is already assigned to this employee.' }, fallback), 'Client is already assigned to this employee.');
  assert.equal(message({ message: 'Validation Failed' }, fallback), 'Some submitted values are invalid. The server did not specify which field. Check the required fields and formats, then try again.');
  assert.equal(message({ data: { password: 'secret', clientName: 'Private name' }, trace: 'trace', message: '' }, fallback), fallback);
  assert.equal(message(null, fallback), fallback);
  assert.equal(message(null, fallback, 403), 'You do not have permission to perform this action.');
  assert.equal(message(null, fallback, 413), 'The uploaded file is too large. Choose a smaller file.');
});

function api(file, status = 400) {
  const exported = {};
  const source = ts.transpileModule(fs.readFileSync(`src/api/${file}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const imports = name => {
    if (name === './apiErrorMessage') return errorMessages;
    if (name.includes('SecureStorageService')) return { SecureStorageService: { getToken: async () => 'test', getOrCreateDeviceId: async () => 'device', subscribeSessionChanges() {} } };
    if (name === './authenticatedRequest') return { requestWithSessionRefresh: async (token, request) => request(token) };
    if (name === 'react-native') return { Platform: { OS: 'web' } };
    if (name.includes('clientMeetingChanges')) return { publishClientMeetingChange() {}, subscribeClientMeetingChanges() {} };
    if (name.includes('types/auth')) return { normalizeAuthRole: value => value };
    throw new Error(`Unexpected dependency: ${name}`);
  };
  new Function('require', 'exports', 'fetch', source)(imports, exported, async () => ({
    ok: status < 400, status, headers: { get: () => null },
    json: async () => ({ success: false, message: 'Validation Failed', errors: [{ field: 'applicationMode', defaultMessage: 'must be 50 characters or fewer' }] }),
  }));
  return exported;
}
const cases = [
  ['CRM profile save', 'crmAssignment', value => value.crmAssignmentApi.updateClientProfile(1, {})],
  ['meeting search', 'meeting', value => value.meetingApi.search({})],
  ['meeting verification', 'meeting', value => value.meetingApi.verify('M1', {})],
  ['client meeting reads', 'clientMeeting', value => value.clientMeetingApi.getProfile('C1')],
  ['client meeting update', 'clientMeeting', value => value.clientMeetingApi.update('C1', { meetingConducted: 'CONDUCTED', meetingDate: '2026-12-22' })],
  ['client verification', 'clientMeeting', value => value.clientMeetingApi.verify('M1', {})],
  ['lead creation', 'lead', value => value.leadApi.createLead({ clientName: 'Test', mobileNumber: '1234567890' })],
  ['lead search', 'leadSearch', value => value.leadSearchApi.search({})],
  ['client work follow', 'clientWorkFollow', value => value.clientWorkFollowApi.getQueue()],
  ['documents', 'clientDocuments', value => value.fetchClientDocument('C1', { id: 1 })],
  ['login', 'auth', value => value.authApi.login({ employeeCode: 'E1', password: 'test' })],
];
for (const [name, file, request] of cases) test(`${name} surfaces structured backend errors`, async () => {
  await assert.rejects(request(api(file)), error => error.message === 'Other Important Information: must be 50 characters or fewer');
});
test('failed envelopes also expose field errors when HTTP status is 200', async () => {
  await assert.rejects(api('crmAssignment', 200).crmAssignmentApi.updateClientProfile(1, {}), /Other Important Information: must be 50/);
});
