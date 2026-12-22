const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const mod = {};
new Function('exports', ts.transpileModule(fs.readFileSync(path.join(__dirname, '../crmClientProfileEdit.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(mod);
test('CRM saves supported profile edits instead of silently dropping address and personal fields', () => {
  const payload = mod.crmClientEditPayload({ city: 'Delhi', occupation: 'Doctor', paymentAmount: '500', clientCode: 'illegal', email: '', investmentTypes: 'SIP, LOAN' }, { email: 'old@example.com' });
  assert.deepEqual(payload, { city: 'Delhi', occupation: 'Doctor', paymentAmount: 500, email: '', investmentTypes: ['SIP', 'LOAN'] });
});
test('CRM preserves unchanged fields and validates numeric edits', () => {
  assert.deepEqual(mod.crmClientEditPayload({ city: 'Delhi' }, { city: 'Delhi' }), {});
  assert.throws(() => mod.crmClientEditPayload({ paymentAmount: 'abc' }, {}), /valid number/);
});

test('Other Important Information accepts text beyond the old limit up to the current backend 1000-character limit', () => {
  for (const length of [51, 1000]) {
    assert.deepEqual(mod.crmClientEditPayload({ applicationMode: 'x'.repeat(length) }, {}), { applicationMode: 'x'.repeat(length) });
  }
  assert.throws(() => mod.crmClientEditPayload({ applicationMode: 'x'.repeat(1001) }, {}), /Other Important Information must be 1000 characters or fewer/);
});

test('CRM submits and reloads Other Important Information longer than 50 characters without truncating', async () => {
  const profile = { id: 7, clientCode: 'C7', applicationMode: 'Old' };
  const text = 'Detailed client information. '.repeat(20).trim();
  const saved = await mod.saveCrmClientProfile(profile, { applicationMode: text }, {
    updateClientProfile: async (id, payload) => {
      assert.equal(id, profile.id);
      assert.deepEqual(payload, { applicationMode: text });
    },
    getAssignedClientProfile: async () => ({ ...profile, applicationMode: text }),
  });
  assert.equal(saved.applicationMode, text);
});
test('CRM includes nominee edits in the supported nested request', () => {
  assert.deepEqual(mod.crmClientEditPayload({ nominee_0_nomineeName: 'New' }, { nominees: [{ nomineeName: 'Old', relationship: 'SON' }] }), { nominees: [{ nomineeName: 'New', relationship: 'SON' }] });
});

test('CRM save uses numeric ID PUT then reloads the persisted profile, including cleared values',async()=>{
 const calls=[];const profile={id:7,clientCode:'C7',email:'old@example.com',city:'Old'};
 const saved=await mod.saveCrmClientProfile(profile,{city:'Delhi',email:''},{updateClientProfile:async(id,payload)=>{calls.push(['put',id,payload]);return{id};},getAssignedClientProfile:async code=>{calls.push(['get',code]);return{...profile,city:'Delhi',email:null};}});
 assert.deepEqual(calls,[['put',7,{city:'Delhi',email:''}],['get','C7']]);assert.equal(saved.city,'Delhi');assert.equal(saved.email,null);
});
test('CRM save reports server no-ops and reload failures instead of pretending edits were saved',async()=>{
 const profile={id:7,clientCode:'C7',city:'Old'};
 await assert.rejects(mod.saveCrmClientProfile(profile,{city:'New'},{updateClientProfile:async()=>profile,getAssignedClientProfile:async()=>profile}),/did not retain.*city/);
 await assert.rejects(mod.saveCrmClientProfile(profile,{city:'New'},{updateClientProfile:async()=>profile,getAssignedClientProfile:async()=>{throw Error('503');}}),/could not be reloaded/);
 await assert.rejects(mod.saveCrmClientProfile(profile,{city:'New'},{updateClientProfile:async()=>{throw Error('Access Denied');}}),/Access Denied/);
});
