const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./loadTs.cjs');

const { selectSalesManagers, selectedSalesManagerId } = loadTs('src/screens/salesTeam/teamMemberSelectors.ts');

test('only selected Sales Managers from member-performance can supply smEmployeeId', () => {
  const members = selectSalesManagers([
    { employeeId: '6101', employeeCode: 'SM-A', roleCode: 'ROLE_SALES_MANAGER' },
    { employeeId: 6103, employeeCode: 'SM-C', roleCode: ' sales manager ' },
    { employeeId: 6202, roleCode: 'SM_TL' },
    { employeeId: 'not-an-id', roleCode: 'SALES_MANAGER' },
  ]);
  assert.deepEqual(members, [
    { employeeId: 6101, employeeCode: 'SM-A', roleCode: 'SALES_MANAGER' },
    { employeeId: 6103, employeeCode: 'SM-C', roleCode: 'SALES_MANAGER' },
  ]);
  assert.equal(selectedSalesManagerId(members, '6103'), 6103);
  assert.equal(selectedSalesManagerId(members, '6202'), undefined);
  assert.equal(selectedSalesManagerId(members, '999'), undefined);
});
