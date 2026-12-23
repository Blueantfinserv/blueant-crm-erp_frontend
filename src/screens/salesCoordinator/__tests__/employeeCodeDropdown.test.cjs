const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../../salesTeam/__tests__/loadTs.cjs');
const options = [
  { value: 'HK0101', label: 'HK0101 - Harsh Kashyap' },
  { value: 'SS2705', label: 'SS2705 - Sarabjeet Singh' },
  { value: 'SK1507', label: 'SK1507 - Shailendra Kumar' },
];

function harness() {
  const states = [], effects = [];
  let cursor = 0;
  const node = (type, props) => ({ type, props });
  const { EmployeeCodeDropdown, employeeDropdownPosition } = loadTs('src/screens/salesCoordinator/components/EmployeeCodeDropdown.tsx', {
    react: {
      useRef: () => ({ current: null }),
      useEffect: effect => effects.push(effect),
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      },
    },
    'react/jsx-runtime': { jsx: node, jsxs: node },
    'react-native': { Platform: { OS: 'ios' }, View: 'View', Text: 'Text', ScrollView: 'ScrollView', StyleSheet: { create: styles => styles } },
    'react-native-paper': { Icon: 'Icon' },
    'src/components/ui/DropdownControls.tsx': { DropdownTrigger: 'DropdownTrigger', DropdownOption: 'DropdownOption' },
    'src/components/ui/SearchField.tsx': { SearchField: 'SearchField' },
  });
  return { employeeDropdownPosition, render: props => { cursor = 0; return EmployeeCodeDropdown({ options, value: '', onChange: () => {}, ...props }); } };
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
}
const isOption = item => item.type === 'Pressable' && item.props.selected !== undefined;
const find = (tree, type) => nodes(tree).find(item => type === 'DropdownTrigger' ? item.props?.accessibilityLabel === 'Select employee code' : type === 'DropdownOption' ? isOption(item) : item.type === type);

test('employee menu remains an inline dropdown with a small scrollable list and name/code search', () => {
  const h = harness();
  let tree = h.render();
  assert.equal(find(tree, 'ScrollView'), undefined);
  find(tree, 'DropdownTrigger').props.onPress();
  tree = h.render();
  assert.equal(find(tree, 'DropdownTrigger').props.accessibilityState.expanded, true);
  assert.equal(Object.assign({}, ...find(tree, 'ScrollView').props.style.filter(Boolean)).maxHeight, 148);
  assert.equal(find(tree, 'Modal'), undefined);
  find(tree, 'SearchField').props.onChangeText('  harsh  ');
  tree = h.render();
  assert.deepEqual(nodes(tree).filter(isOption).map(item => item.props.accessibilityLabel), ['HK0101 - Harsh Kashyap']);
  find(tree, 'SearchField').props.onChangeText('ss2705');
  tree = h.render();
  assert.equal(find(tree, 'DropdownOption').props.accessibilityLabel, 'SS2705 - Sarabjeet Singh');
  find(tree, 'SearchField').props.onClear();
  tree = h.render();
  assert.equal(nodes(tree).filter(isOption).length, 3);
});

test('selecting an employee sends its original code, closes the dropdown and resets search on reopen', () => {
  const h = harness();
  let selected;
  const props = { onChange: code => { selected = code; }, compact: true };
  find(h.render(props), 'DropdownTrigger').props.onPress();
  let tree = h.render(props);
  find(tree, 'SearchField').props.onChangeText('shailendra');
  tree = h.render(props);
  find(tree, 'DropdownOption').props.onPress();
  assert.equal(selected, 'SK1507');
  tree = h.render({ ...props, value: selected });
  assert.equal(find(tree, 'ScrollView'), undefined);
  assert.equal(find(tree, 'DropdownTrigger').props.style[1].height, 32);
  find(tree, 'DropdownTrigger').props.onPress();
  tree = h.render({ ...props, value: selected });
  assert.equal(find(tree, 'SearchField').props.value, '');
  assert.equal(nodes(tree).filter(isOption).length, 3);
});

test('unmatched search shows an empty state and disabling the form hides the list', () => {
  const h = harness();
  find(h.render(), 'DropdownTrigger').props.onPress();
  find(h.render(), 'SearchField').props.onChangeText('unknown');
  const tree = h.render();
  assert.equal(find(tree, 'DropdownOption'), undefined);
  assert.ok(nodes(tree).some(item => item.props?.children === 'No matching employees'));
  assert.equal(find(h.render({ disabled: true }), 'ScrollView'), undefined);
});


test('dropdown placement stays within the viewport and opens above a field near the bottom', () => {
  const { employeeDropdownPosition: place } = harness();
  const below = place({left:20,top:100,bottom:142,width:260},390,800);
  assert.equal(below.opensAbove,false);
  assert.equal(below.top,146);
  assert.equal(below.maxHeight,180);
  const above = place({left:260,top:600,bottom:642,width:260},390,700);
  assert.equal(above.opensAbove,true);
  assert.equal(above.top,596);
  assert.equal(above.left+above.width<=382,true);
  const narrow = place({left:12,top:200,bottom:232,width:400},320,500);
  assert.equal(narrow.width,304);
  assert.equal(narrow.left,8);
});

test('native employee dropdown is removed from form layout flow so opening it cannot grow the parent', () => {
  const h=harness();
  find(h.render(),'DropdownTrigger').props.onPress();
  const tree=h.render();
  const menu=tree.props.children[1];
  const style=Object.assign({},...menu.props.style.filter(Boolean));
  assert.equal(style.position,'absolute');
  assert.equal(style.bottom,'100%');
  assert.equal(style.maxHeight,180);
});

test('dropdown is constrained by the parent card even when the browser has more space below', () => {
  const { employeeDropdownPosition: place } = harness();
  const bounds = { left: 200, right: 700, top: 250, bottom: 500 };
  const placement = place({ left: 300, top: 400, bottom: 442, width: 220 }, 1000, 900, bounds);
  assert.equal(placement.opensAbove, true);
  assert.ok(placement.top - placement.maxHeight >= bounds.top + 6);
  assert.ok(placement.top <= bounds.bottom - 6);
  assert.ok(placement.left >= bounds.left + 6);
  assert.ok(placement.left + placement.width <= bounds.right - 6);
});

test('Best Time to Meet reuses the compact dropdown and preserves backend enum values', () => {
  const h = harness();
  let chosen;
  const props = {
    label: 'Best Time to Meet', placeholder: 'Select best time', searchable: false,
    options: [{ value: 'NINE_TO_TWELVE', label: '9:00 AM - 12:00 PM' }, { value: 'TWELVE_TO_THREE', label: '12:00 PM - 3:00 PM' }],
    onChange: value => { chosen = value; },
  };
  let tree = h.render(props);
  nodes(tree).find(item => item.props?.accessibilityLabel === 'Best Time to Meet').props.onPress();
  tree = h.render(props);
  assert.equal(find(tree, 'SearchField'), undefined);
  find(tree, 'DropdownOption').props.onPress();
  assert.equal(chosen, 'NINE_TO_TWELVE');
  assert.equal(find(h.render({ ...props, value: chosen }), 'ScrollView'), undefined);
});
