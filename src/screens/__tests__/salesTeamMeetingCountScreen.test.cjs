const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../salesTeam/__tests__/loadTs.cjs');

const meetings = [
  { leadId: 1, leadCode: 'L1', clientName: 'First Lead', meetingCode: 'M1', meetingDate: '2026-12-10', meetingNumber: 1 },
  { leadId: 2, leadCode: 'L2', clientName: 'Second Lead', meetingCode: 'M2', meetingDate: '2026-12-11', meetingNumber: 2, meetingRemarks: 'Follow-up' },
];

function harness({ records = meetings, loading = false, error = null, prospects = meetings.map(meeting => ({
  leadId: meeting.leadId, leadCode: meeting.leadCode, clientName: meeting.clientName,
})), width = 1400, rosterMembers = [] } = {}) {
  const states = [];
  let cursor = 0;
  const source = { prospects, day: '2026-12-16', error, reload: () => { source.retries += 1; }, retries: 0 };
  const performance = { conductedMeetings: records?.flat() ?? null, meetingsByCount: records, loading, error: null, retry: () => { performance.retries += 1; }, retries: 0 };
  const node = (type, props) => ({ type, props });
  const output = loadTs('src/screens/SalesTeamMeetingCountScreen.tsx', {
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
      useMemo: callback => callback(),
    },
    'react/jsx-runtime': { jsx: node, jsxs: node },
    'react-native': Object.assign(
      Object.fromEntries(['ActivityIndicator', 'FlatList', 'Pressable', 'Text', 'TextInput', 'View'].map(name => [name, name])),
      { StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width }) },
    ),
    'react-native-paper': { Icon: 'Icon' },
    'src/components/ui/SearchField.tsx': { SearchField: 'TextInput' },
 'src/components/CustomDateRangeFilter.tsx': { CustomDateRangeFilter: 'CustomDateRangeFilter' },
    'src/screens/salesTeam/taskMapper.ts': {
      mapTeamProspectToSalesTask: (item, index) => ({ id: item.meetingCode, leadId: item.leadId, name: item.clientName, remarks: item.lastRemarks, index }),
    },
    'src/modules/salesManager/dashboard/components/meetingProspectHighlight.ts': {
      ...loadTs('src/modules/salesManager/dashboard/components/meetingProspectHighlight.ts'),
      createMeetingProspectHighlighter: leads => meeting => leads.some(lead => (
        (meeting.leadId !== undefined && lead.leadId === meeting.leadId)
        || Boolean(meeting.leadCode && lead.leadCode === meeting.leadCode)
      )) ? undefined : { label: 'Not in current prospect list', reason: 'Missing from active prospects.' },
    },
    'src/screens/salesTeam/useTeamCreatedClients.ts': { useTeamCreatedClients: () => ({members:rosterMembers,error:null,reload:()=>{}}) },
    'src/screens/salesTeam/useTeamProspects.ts': { useTeamProspects: () => source },
    'src/screens/salesTeam/useTeamMeetingPerformance.ts': { useTeamMeetingPerformance: () => performance },
    'src/modules/salesManager/tasks/components/SalesTaskCard.tsx': { SalesTaskCard: 'SalesTaskCard' },
  });
  return {
    source,
    performance,
    render: props => {
      cursor = 0;
      return Object.values(output)[0](props);
    },
  };
}

function find(node, type) {
  if (!node || typeof node !== 'object') return null;
  if (node.type === type) return node;
  for (const child of [node.props?.children].flat(Infinity)) {
    const result = find(child, type);
    if (result) return result;
  }
  return null;
}

function findWithText(node, type, text) {
  if (!node || typeof node !== 'object') return null;
  if (node.type === type && containsText(node, text)) return node;
  for (const child of [node.props?.children].flat(Infinity)) {
    const result = findWithText(child, type, text);
    if (result) return result;
  }
  return null;
}

function containsText(node, text) {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'Text' && textContent(node.props?.children).includes(text)) return true;
  return [node.props?.children].flat(Infinity).some(child => containsText(child, text));
}

function textContent(value) {
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return '';
}

test('meeting-count list uses the SM row layout and keeps cumulative leads', () => {
  const firstBarLeads = [{ ...meetings[0], meetingNumber: 7 }, meetings[1]];
  const harnessed = harness({ records: [firstBarLeads, [meetings[1]]] });
  let opened;
  const props = { userId: 81, meetingNumber: 1, onBack: () => {}, onOpenDetails: task => { opened = task; } };
  const tree = harnessed.render(props);
  const list = find(tree, 'FlatList');

  assert.equal(find(tree, 'Text').props.children, 'Meeting Frequency');
  assert.deepEqual(list.props.data.map(item => item.meeting.leadId), [1, 2]);
  const row = list.props.renderItem({ item: list.props.data[0], index: 0 });
  assert.ok(containsText(row, 'At least 1 meetings conducted'));
  assert.ok(!containsText(row, '7th Meeting'));
  find(row, 'Pressable').props.onPress();
  assert.equal(opened.leadId, 1);
});

test('meeting-count list excludes leads outside the active team prospects', () => {
  const harnessed = harness({ records: [[meetings[0]]], prospects: [{ leadId: 2, leadCode: 'L2' }] });
  const tree = harnessed.render({ userId: 81, meetingNumber: 1, onBack: () => {}, onOpenDetails: () => {} });
  assert.equal(find(tree,'FlatList').props.data.length,0);
  assert.equal(containsText(tree, '1 record is outside active prospects. Highlighted below.'),false);
});

test('prospect-load errors show a retry action instead of an endless loading state', () => {
  const harnessed = harness({ records: null, loading: true, error: 'Could not load team prospects', prospects: null });
  const tree = harnessed.render({ userId: 81, meetingNumber: 1, onBack: () => {}, onOpenDetails: () => {} });
  const retry = findWithText(tree, 'Pressable', 'Retry');
  assert.ok(retry);
  retry.props.onPress();
  assert.equal(harnessed.performance.retries, 1);
  assert.equal(harnessed.source.retries, 1);
});

test('mobile meeting-count list page uses 2px side padding', () => {
  const tree = harness({ width: 360, records: [meetings, meetings] }).render({ userId: 81, meetingNumber: 1, onBack: () => {}, onOpenDetails: () => {} });
  assert.ok(tree.props.style.some(style => style?.paddingHorizontal === 2));
  assert.ok(tree.props.style.some(style => style?.gap === 10));
  const hero = tree.props.children[0];
  assert.ok(hero.props.style.some(style => style?.paddingHorizontal === 18 && style.borderBottomWidth === 1));
  const panel = tree.props.children[1];
  assert.ok(panel.props.style.some(style => style?.borderWidth === 0));
});

test('selected manager meeting-count list uses the same scoped history as its graph',()=>{
 const records=[[
  {...meetings[0],assignedEmployeeId:10,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
  {...meetings[1],assignedEmployeeId:20,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'},
 ]];
 const h=harness({records,prospects:[{leadId:1,leadCode:'L1',assignedSalesPersonId:10},{leadId:2,leadCode:'L2',assignedSalesPersonId:20}],rosterMembers:[{employeeId:10,employeeCode:'A'},{employeeId:20,employeeCode:'B'}]});
 const tree=h.render({employeeId:10,meetingNumber:1,userId:701,onBack:()=>{},onOpenDetails:()=>{}});
 const list=find(tree,'FlatList');
 assert.equal(list.props.data.length,1);
 assert.equal(list.props.data[0].meeting.meetingCode,'M1');
});

test('exact difference drilldown contains only leads with exactly N active verified meetings',()=>{
 const first={...meetings[0],assignedEmployeeId:10,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'};
 const second={...meetings[1],assignedEmployeeId:10,meetingStatus:'COMPLETED',verificationStatus:'VERIFIED'};
 const h=harness({records:[[first,second,{...second,meetingCode:'M3'}]],prospects:[{leadId:1,assignedSalesPersonId:10},{leadId:2,assignedSalesPersonId:10}],rosterMembers:[{employeeId:10}]});
 const tree=h.render({employeeId:10,meetingNumber:1,meetingCountMode:'exact',userId:701,onBack:()=>{},onOpenDetails:()=>{}});
 const list=find(tree,'FlatList');
 assert.deepEqual(list.props.data.map(row=>row.meeting.leadId),[1]);
 assert.ok(containsText(list.props.renderItem({item:list.props.data[0],index:0}),'Exactly 1 meetings conducted'));
});


test('meeting frequency range filters the displayed meeting dates and Clear restores the complete bucket',()=>{
 const h=harness({records:[meetings,meetings]});
 const p={userId:81,meetingNumber:1,onBack(){},onOpenDetails(){}};
 const findNode=(node,type)=>{if(!node||typeof node!=='object')return null;if(node.type===type)return node;for(const child of [node.props?.children].flat(Infinity)){const found=findNode(child,type);if(found)return found;}return null;};
 findNode(h.render(p),'CustomDateRangeFilter').props.onChange({from:'2026-12-11',to:'2026-12-11'});
 assert.deepEqual(findNode(h.render(p),'FlatList').props.data.map(row=>row.meeting.leadId),[2]);
 findNode(h.render(p),'CustomDateRangeFilter').props.onChange(null);
 assert.equal(findNode(h.render(p),'FlatList').props.data.length,2);
});


test('frequency search combines with the date window and both controls stay inside the existing header',()=>{
 const records=[[{...meetings[0],mobileNumber:'9988776655'},meetings[1]]];
 const h=harness({records});const p={userId:81,meetingNumber:1,onBack(){},onOpenDetails(){}};
 let tree=h.render(p);const hero=tree.props.children[0];
 assert.ok(find(hero,'TextInput'));assert.ok(find(hero,'CustomDateRangeFilter'));
 find(tree,'TextInput').props.onChangeText(' first ');
 assert.deepEqual(find(h.render(p),'FlatList').props.data.map(row=>row.meeting.leadId),[1]);
 find(h.render(p),'CustomDateRangeFilter').props.onChange({from:'2026-12-11',to:'2026-12-11'});
 assert.equal(find(h.render(p),'FlatList').props.data.length,0);
 find(h.render(p),'CustomDateRangeFilter').props.onChange(null);
 find(h.render(p),'TextInput').props.onChangeText('998877');
 assert.equal(find(h.render(p),'FlatList').props.data.length,1);
 find(h.render(p),'TextInput').props.onChangeText('M2');
 assert.deepEqual(find(h.render(p),'FlatList').props.data.map(row=>row.meeting.leadId),[2]);
});
