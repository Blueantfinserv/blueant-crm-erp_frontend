const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../salesTeam/__tests__/loadTs.cjs');
const { SERVICE_REQUEST_FORM_URL } = loadTs('src/modules/salesManager/tasks/taskConstants.ts');

function button(openURL) {
  const alerts = [];
  const { ServiceRequestButton } = loadTs('src/screens/dashboard/ServiceRequestButton.tsx', {
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'react-native': { Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: value => value }, Linking: { openURL }, Alert: { alert: (...args) => alerts.push(args) } },
    'react-native-paper': { Icon: 'Icon' },
  });
  return { render: compact => ServiceRequestButton({ compact }), alerts };
}

test('desktop and compact dashboard buttons open the existing Service Request Google Form', async () => {
  const urls = [];
  const h = button(async url => urls.push(url));
  for (const compact of [false, true]) {
    const node = h.render(compact);
    assert.equal(node.props.accessibilityLabel, 'Create service request');
    await node.props.onPress();
  }
  assert.deepEqual(urls, [SERVICE_REQUEST_FORM_URL, SERVICE_REQUEST_FORM_URL]);
});

test('failure to open the form gives a visible, actionable message', async () => {
  const h = button(async () => { throw new Error('Unavailable'); });
  await h.render(true).props.onPress();
  assert.equal(h.alerts[0][0], 'Could not open Service Request');
});
