const { withUiModules } = require('../../../testUtils/uiTestModules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const output = ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/clientVerificationSearch.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exported = {}; new Function('exports', output)(exported);

function renderAssignedFilterTree(openFilter, query = '', { verified = true, records, filters = {}, directoryNames = [], onFiltersChange = () => {}, onClear } = {}) {
  const constants = {};
  new Function('exports', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/coordinatorConstants.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(constants);
  let stateIndex = 0;
  const imports = name => {
    if (name === 'react') return { memo: value => value, useEffect: () => {}, useMemo: fn => fn(), useRef: value => ({ current: value }), useState: value => { const index = stateIndex++; return [index === 0 ? openFilter : index === 2 ? query : index === 3 ? directoryNames : value, () => {}]; } };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', TextInput: 'Input', View: 'View', useWindowDimensions: () => ({ width: 1400 }) };
    if (name.endsWith('/CustomDateRangeFilter')) return { CustomDateRangeFilter: 'CustomDateRangeFilter' };
    if (name.endsWith('/coordinatorConstants')) return constants;
    if (name.endsWith('/coordinatorUtils')) return {
      meetingRole: row => row.employeeRole,
      assignedEmployeeDisplayName: row => row.assignedEmployeeFullName ?? row.employeeName ?? row.assignedEmployeeName,
      meetingFilterOptionValues: (rows, key) => [...new Set(rows.map(row => key === 'employeeName'
        ? row.assignedEmployeeFullName ?? row.employeeName ?? row.assignedEmployeeName
        : key === 'employeeRole' ? row.employeeRole : row[key]).filter(Boolean))].sort(),
      show: value => String(value ?? ''),
    };
    if (name.endsWith('/salesCoordinatorStyles')) return { styles: {} };
    return {};
  };
  const component = {};
  new Function('exports', 'require', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/components/MeetingTable.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText)(component, withUiModules(imports));
  return component.MeetingTableHeader({ verified, records: records ?? [{ clientName: 'Lead', employeeName: 'Rajat', employeeRole: 'SM' }], filters, onFiltersChange, onClear });
}

function renderAssignedFilter(openFilter, query = '', options = {}) {
  const tree = renderAssignedFilterTree(openFilter, query, options);
  const text = node => node == null || typeof node === 'boolean' ? '' : typeof node !== 'object' ? String(node) : Array.isArray(node) ? node.map(text).join('') : text(node.props?.children);
  return text(tree);
}

function findNode(tree, type) {
  if (!tree || typeof tree !== 'object') return undefined;
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const found = findNode(child, type);
      if (found) return found;
    }
    return undefined;
  }
  if (tree.type === type) return tree;
  return findNode(tree.props?.children, type);
}

test('Verified Assigned To includes directory names even when they are not on the current page', () => {
  const text = renderAssignedFilter('employeeName');
  assert.ok(text.includes('Divya Gupta')); assert.ok(!text.includes('Monika Soni')); assert.ok(text.includes('Rajat'));
});

test('Verified Assigned To excludes Monika Soni from directory, record and typed options', () => {
  const records = [{ clientName: 'Client', employeeName: 'Monika Soni', employeeRole: 'SC' }];
  for (const query of ['', 'Monika', 'Monika Soni']) {
    const text = renderAssignedFilter('employeeName', query, { records, directoryNames: ['Monika Soni'] });
    assert.ok(!text.includes('Monika Soni'));
  }
});

test('Today Assigned To only includes names present in pending meetings', () => {
  const text = renderAssignedFilter('employeeName', '', {
    verified: false,
    records: [{ clientName: 'Pending client', employeeName: 'Vikram Aggrawal', employeeRole: 'RM' }],
    filters: { employeeName: 'Avesh Sir' },
  });
  assert.ok(text.includes('Vikram Aggrawal'));
  assert.ok(!text.includes('Avesh Sir'));
});

test('Verified role dropdown retains all configured roles and does not offer arbitrary typed enum values', () => {
  assert.ok(!renderAssignedFilter('employeeRole', 'InvalidRole').includes('InvalidRole'));
  const text = renderAssignedFilter('employeeRole');
  assert.ok(text.includes('SC')); assert.ok(text.includes('RM')); assert.ok(text.includes('SM'));
});

test('search sends supported criteria to verification API and reads all matching pages for concatenated legacy view', async () => {
  const calls = [];
  const rows = await exported.searchClientVerifications(async (body, page, size) => {
    calls.push({ body, page, size });
    return { content: [{ meetingCode: 'M' + page, clientCode: 'C' + page, verificationStatus: 'VERIFIED' }], totalPages: 2 };
  }, ' Alice ', { employeeRole: 'RELATIONSHIP_MANAGER', employeeName: 'Vikram', meetingDate: 'range:2026-11-01,2026-11-30' });
  assert.equal(rows.length, 2); assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { body: { verificationStatus: 'VERIFIED', keyword: 'Alice', employeeName: 'Vikram', employeeRole: 'RM', fromDate: '2026-11-01', toDate: '2026-11-30' }, page: 0, size: 100 });
});

test('role filter values use the verification endpoint short enum, not CRM role names', () => {
  for (const [role, expected] of [['SC', 'SC'], ['SM', 'SM'], ['RM', 'RM'], ['SALES_COORDINATOR', 'SC'], ['RELATIONSHIP_MANAGER', 'RM'], ['SALES_MANAGER', 'SM'], ['ROLE_SALES_COORDINATOR', 'SC'], ['Sales Coordinator', 'SC']]) {
    const criteria = exported.clientVerificationCriteria('', { employeeRole: role });
    assert.deepEqual(criteria[0], { verificationStatus: 'VERIFIED', employeeRole: expected });
    if (expected !== 'SC') assert.equal(criteria.length, 1);
    assert.ok(criteria.every(body => !body.employeeRole || ['RM', 'SC', 'SM', 'OTHER'].includes(body.employeeRole)));
  }
});

test('Assigned To uses one visible-name query when the directory has an employee code', async () => {
  for (const [name, code] of [['Vikram Aggrawal', 'VA0607'], ['Divya Gupta', 'DG1906']]) {
    const calls = []; let active = 0, peak = 0;
    const rows = await exported.searchClientVerifications(async (body, page) => {
      calls.push({ body, page });
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active--;
      return { content: [{
        meetingCode: code, clientId: 7, clientCode: 'CLIENT7', assignedEmployeeCode: code,
        assignedEmployeeName: name, employeeRole: code === 'DG1906' ? 'SC' : 'RM',
        verificationStatus: 'VERIFIED',
      }], totalElements: 1, totalPages: 1 };
    }, '', { employeeName: name }, undefined, [{ fullName: name, employeeCode: code }]);

    assert.deepEqual(calls.map(call => call.body.employeeName), [name]);
    assert.equal(peak, 1, 'a successful name query should not issue a speculative code request');
    assert.deepEqual(rows.map(row => row.assignedEmployeeName), [name]);
    assert.deepEqual(rows[0].assignedToMatches, [name]);
  }
});

test('SC filter includes displayed SCs whose historical backend role is RM, without broad catalog retrieval', async () => {
  const constants = {};
  new Function('exports', ts.transpileModule(fs.readFileSync('src/screens/salesCoordinator/coordinatorConstants.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(constants);
  const utils = {}, filters = {}, data = {};
  const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function('exports', 'require', compile('src/screens/salesCoordinator/coordinatorUtils.ts'))(utils, withUiModules(() => constants));
  new Function('exports', 'require', compile('src/screens/salesCoordinator/coordinatorFilters.ts'))(filters, withUiModules(() => utils));
  const answers = {};
  new Function('exports', compile('src/screens/salesCoordinator/clientVerificationAnswers.ts'))(answers);
  new Function('exports', 'require', compile('src/screens/salesCoordinator/coordinatorData.ts'))(data, withUiModules(name => name.endsWith('/coordinatorUtils') ? utils : name.endsWith('/clientVerificationAnswers') ? answers : { clientMeetingApi: {} }));
  const entries = [
    ['Monika Soni', 'RM', 'MS1202'], ['Divya Gupta', 'RM', 'DG1906'], ['Rahul Kumar', 'RM', 'RK'], ['Atul', 'SM', 'AK'],
  ].map(([name, role, code], index) => ({ meetingCode: 'M' + index, clientCode: 'C' + index, clientId: index,
    clientName: 'Client ' + index, assignedEmployeeName: name, assignedEmployeeCode: code, employeeRole: role,
    verificationStatus: 'VERIFIED', meetingDate: '2026-11-26', nextFollowupDate: null, aloneWith: 'SELF', meetingConducted: 'CONDUCTED' }));
  const calls = [];
  const fetch = async body => {
    calls.push(body);
    assert.ok(body.employeeRole || body.employeeName || body.employeeCode, 'SC candidates must remain server-filtered');
    return { content: entries.filter(row => (!body.employeeRole || row.employeeRole === body.employeeRole)
      && (!body.employeeName || row.assignedEmployeeName.toLowerCase() === body.employeeName.toLowerCase())
      && (!body.employeeCode || row.assignedEmployeeCode === body.employeeCode)), totalPages: 1 };
  };
  const found = await exported.searchClientVerifications(fetch, '', { employeeRole: 'SC' });
  const records = await data.loadVerifiedClientSearchRecords(found);
  assert.deepEqual(filters.filterMeetingRecords(records, { employeeRole: 'SC' }).map(row => row.employeeName).sort(), ['Divya Gupta', 'Monika Soni']);
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.filter(body => body.employeeName).map(body => body.employeeName).sort(), ['Divya Gupta', 'Monika Soni']);
  calls.length = 0;
  const selected = await exported.searchClientVerifications(fetch, '', { employeeRole: 'SC', employeeName: 'Monika Soni', meetingDate: 'range:2026-11-01,2026-11-30' });
  assert.deepEqual(selected.map(row => row.assignedEmployeeName), ['Monika Soni']);
  assert.ok(calls.every(body => ['Monika Soni', 'Monika'].includes(body.employeeName) && body.fromDate === '2026-11-01' && body.toDate === '2026-11-30'));
  assert.equal(calls.filter(body => body.employeeName === 'Monika').length, 1, 'Only the empty full-name candidate needs a first-name fallback');
  for (const role of ['RM', 'SM']) {
    calls.length = 0; await exported.searchClientVerifications(fetch, '', { employeeRole: role });
    assert.equal(calls.length, 1); assert.equal(calls[0].employeeRole, role);
  }
});

test('multi-selection OR queries deduplicate meetings; shared phones never establish identity', async () => {
  let calls = 0;
  const records = await exported.searchClientVerifications(async () => {
    calls++; return { content: [ { meetingCode: 'M1', clientCode: 'A', clientMobileNumber: '999' }, { meetingCode: 'M2', clientCode: 'B', clientMobileNumber: '999' }, { meetingCode: 'R', verificationStatus: 'REJECTED' } ], totalPages: 1 };
  }, '', { employeeName: 'One|Two' });
  assert.equal(calls, 2); assert.deepEqual(records.map(row => row.clientCode), ['A', 'B']);
});

test('multi-page OR searches fetch pages with a shared concurrency limit and preserve result order', async () => {
  let active = 0, peak = 0;
  const calls = [];
  const records = await exported.searchClientVerifications(async (body, page) => {
    calls.push([body.employeeName, page]);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 2));
    active--;
    return { content: [{ meetingCode: `${body.employeeName}-${page}`, verificationStatus: 'VERIFIED' }], totalPages: 3 };
  }, '', { employeeName: 'One|Two' });
  assert.equal(calls.length, 6);
  assert.equal(peak, 3);
  assert.deepEqual(records.map(row => row.meetingCode), ['One-0', 'One-1', 'One-2', 'Two-0', 'Two-1', 'Two-2']);
});

test('search failures remain errors, cancellation stops pagination, conflicting identities reject', async () => {
  await assert.rejects(exported.searchClientVerifications(async () => { throw Object.assign(Error('Forbidden'), { status: 403 }); }, 'Alice', {}), /Forbidden/);
  const controller = new AbortController(); let calls = 0;
  await assert.rejects(exported.searchClientVerifications(async () => { calls++; controller.abort(); return { content: [], totalPages: 3 }; }, '', {}, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
  await assert.rejects(exported.searchClientVerifications(async (_, page) => ({ content: [{ meetingCode: 'M', clientId: page }], totalPages: 2 }), '', {}), /identity mismatch/);
});


test('Verified meeting type options retain standard stages in numeric order',()=>{
 const text=renderAssignedFilter('meetingTitle');
 const expected=['Intro Meeting','1st Meeting','2nd Meeting','3rd Meeting','4th Meeting','5th Meeting','6th Meeting','7th Meeting','8th Meeting','9th Meeting','10th Meeting','Client Meeting'];
 const positions=expected.map(value=>text.indexOf(value));assert.ok(positions.every(position=>position>=0));
 assert.ok(positions.slice(1).every((position,index)=>position>positions[index]));
});

test('Verified Meeting Date opens the shared custom range picker and keeps the existing range filter format', () => {
  let update;
  const tree = renderAssignedFilterTree(null, '', {
    filters: { meetingDate: 'range:2026-11-01,2026-11-30', employeeName: 'Rajat' },
    onFiltersChange: next => { update = next; },
  });
  const picker = findNode(tree, 'CustomDateRangeFilter');
  assert.ok(picker);
  assert.deepEqual(picker.props.value, { from: '2026-11-01', to: '2026-11-30' });
  picker.props.onChange({ from: '2026-12-01', to: '2026-12-21' });
  assert.deepEqual(update({ meetingDate: 'range:2026-11-01,2026-11-30', employeeName: 'Rajat' }), {
    meetingDate: 'range:2026-12-01,2026-12-21',
    employeeName: 'Rajat',
  });
});


test('Clear Filter invokes the parent search/filter reset and retains standalone column-clear behavior',()=>{
 const walk=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(walk):[node,...walk(node.props?.children)];
 let resets=0,columns=0;
 const tree=renderAssignedFilterTree(null,'',{onClear:()=>resets++,onFiltersChange:()=>columns++});
 const button=walk(tree).find(node=>node.type?.name==='ClearMeetingFiltersButton');
 assert.ok(button);
 const rendered=button.type(button.props);
 assert.equal(rendered.props.accessibilityLabel,'Clear search and filters');
 rendered.props.onPress();assert.equal(resets,1);assert.equal(columns,0);
 let update;
 const fallback=renderAssignedFilterTree(null,'',{onFiltersChange:value=>update=value});
 walk(fallback).find(node=>node.type?.name==='ClearMeetingFiltersButton').props.onPress();
 assert.deepEqual(update,{});
});
