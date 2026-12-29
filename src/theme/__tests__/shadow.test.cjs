const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../../screens/salesTeam/__tests__/loadTs.cjs');

test('web shadows use only boxShadow with the same offset, blur, color and opacity', () => {
  const { platformShadow } = loadTs('src/theme/shadow.ts', { 'react-native': { Platform: { OS: 'web' }, processColor: () => 0xff2563eb } });
  assert.deepEqual(platformShadow({ shadowColor: '#2563EB', shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 10 } }), {
    boxShadow: '0px 10px 16px rgba(37,99,235,0.22)',
  });
  assert.deepEqual(platformShadow({ shadowOpacity: 0 }), { boxShadow: '0px 0px 0px rgba(37,99,235,0.00)' });
});

test('web shadow alpha combines rgba color opacity and shadow opacity', () => {
  const { platformShadow } = loadTs('src/theme/shadow.ts', { 'react-native': { Platform: { OS: 'web' }, processColor: () => 0x800f172a } });
  assert.equal(platformShadow({ shadowColor: 'rgba(15,23,42,0.5)', shadowOpacity: 0.5 }).boxShadow, '0px 0px 0px rgba(15,23,42,0.25)');
});

test('native shadow configuration retains its original values and identity', () => {
  const { platformShadow } = loadTs('src/theme/shadow.ts', { 'react-native': { Platform: { OS: 'ios' } } });
  const config = { shadowColor: '#123456', shadowRadius: 10, shadowOpacity: 0.4, shadowOffset: { width: 0, height: 3 } };
  assert.equal(platformShadow(config), config);
});
