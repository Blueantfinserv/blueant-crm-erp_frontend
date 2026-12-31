const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../../../screens/salesTeam/__tests__/loadTs.cjs');
const {resolveSemanticTheme}=loadTs('src/theme/designTokens.ts');
const flatten=style=>Object.assign({},...[style].flat(Infinity).filter(value=>value&&typeof value==='object'));
function harness(mode='light'){
 const states=[];let cursor=0;
 const mock={react:{forwardRef:fn=>fn,createContext:value=>({value,Provider:'Provider'}),useContext:()=>resolveSemanticTheme(mode),useState:initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return[states[i],value=>states[i]=value];}},
  'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'Fragment'},
  'react-native':{Platform:{OS:'web'},Pressable:'Pressable',View:'View',Text:'Text',TextInput:'TextInput',ActivityIndicator:'Spinner'},'react-native-paper':{Icon:'Icon'}};
 const modules={Button:loadTs('src/components/ui/Button.tsx',mock).Button,SearchField:loadTs('src/components/ui/SearchField.tsx',mock).SearchField,Surface:loadTs('src/components/ui/Surface.tsx',mock).Surface};
 return{render:(name,props,ref)=>{cursor=0;let node=modules[name](props,ref);while(typeof node.type==='function')node=node.type(node.props,node.props.ref);return node;}};
}
function geometry(style){return Object.fromEntries(Object.entries(flatten(style)).filter(([key])=>/width|height|padding|margin|radius|gap|align|justify|flex|position|offset|^borderWidth$/i.test(key)&&!key.startsWith('outline')));}

for(const mode of ['light','dark']){
 test(`${mode}: semantic buttons preserve geometry, onPress, refs, accessibility and loading/disabled behavior`,()=>{
  const h=harness(mode),ref={current:null},onPress=()=>{},custom=state=>[{width:137,height:40,paddingHorizontal:12},state.pressed&&{opacity:.8}];
  const props={label:'Save',onPress,style:custom,size:'medium',accessibilityState:{selected:true},nativeID:'action'};
  const before=h.render('Button',props,ref),after=h.render('Button',{...props,appearance:'semantic'},ref);
  assert.equal(after.type,'Pressable');assert.equal(after.props.ref,ref);assert.equal(after.props.onPress,onPress);assert.equal(after.props.nativeID,'action');
  assert.deepEqual(geometry(before.props.style({pressed:false})),geometry(after.props.style({pressed:false})));
  assert.equal(flatten(after.props.style({pressed:false})).backgroundColor,resolveSemanticTheme(mode).colors['brand.primary']);
  assert.equal(flatten(after.props.style({pressed:true})).opacity,.8);assert.equal(after.props.accessibilityState.selected,true);
  const loading=h.render('Button',{...props,appearance:'semantic',loading:true},ref);
  assert.equal(loading.props.disabled,true);assert.equal(loading.props.accessibilityState.busy,true);
  assert.equal(loading.props.children.props.children[0].type,'Spinner');
  assert.equal(h.render('Button',{...props,appearance:'semantic',disabled:true},ref).props.disabled,true);
 });
 test(`${mode}: semantic preserveLayout buttons add colors but no geometry, and custom children remain identical`,()=>{
  const h=harness(mode),children={type:'ExistingChild'},style={width:100,height:28,padding:3,borderRadius:4};
  const node=h.render('Button',{appearance:'semantic',preserveLayout:true,style,children});
  assert.equal(node.props.children,children);assert.deepEqual(geometry(node.props.style({pressed:false})),style);
 });
 test(`${mode}: semantic search retains the fragment shape, controlled value, cursor, callbacks and ref`,()=>{
  const h=harness(mode),ref={current:null},onChangeText=()=>{},onClear=()=>{},selection={start:2,end:2},accessory={type:'Accessory'};
  const props={value:'client',onChangeText,onClear,selection,keyboardType:'default',leadingIcon:'magnify',trailingAccessory:accessory,inputStyle:{width:230,height:40,padding:10,borderWidth:1,borderRadius:10}};
  const before=h.render('SearchField',props,ref),after=h.render('SearchField',{...props,appearance:'semantic'},ref);
  assert.equal(before.props.children.length,after.props.children.length);
  const input=after.props.children[1];assert.equal(input.props.ref,ref);assert.equal(input.props.value,'client');assert.equal(input.props.onChangeText,onChangeText);assert.equal(input.props.selection,selection);
  assert.deepEqual(geometry(before.props.children[1].props.style),geometry(input.props.style));
  assert.equal(flatten(input.props.style).color,resolveSemanticTheme(mode).colors['text.primary']);
  assert.equal(after.props.children[2],accessory);assert.equal(after.props.children[3].props.onPress,onClear);
 });
 test(`${mode}: ordinary semantic surfaces keep their dimensions, radius, event handlers and content`,()=>{
  const h=harness(mode),children=['existing'],onLayout=()=>{},style={width:240,minHeight:88,padding:12};
  const before=h.render('Surface',{children,style,onLayout}),after=h.render('Surface',{children,style,onLayout,appearance:'semantic'});
  assert.equal(after.type,'View');assert.equal(after.props.children,children);assert.equal(after.props.onLayout,onLayout);
  assert.deepEqual(geometry(before.props.style),geometry(after.props.style));
  assert.equal(flatten(after.props.style).backgroundColor,resolveSemanticTheme(mode).colors['surface.default']);
  const kept=h.render('Surface',{children,style,appearance:'semantic',preserveLayout:true});assert.deepEqual(geometry(kept.props.style),style);
 });
}

test('semantic button focus/hover callbacks compose exactly once and the focus outline does not change geometry',()=>{
 const h=harness(),calls=[];const props={appearance:'semantic',label:'Save',onFocus:e=>calls.push(e),onBlur:e=>calls.push(e),onHoverIn:e=>calls.push(e),onHoverOut:e=>calls.push(e)};
 let node=h.render('Button',props);const baseline=geometry(node.props.style({pressed:false}));
 node.props.onFocus('focus');node=h.render('Button',props);
 assert.equal(flatten(node.props.style({pressed:false})).outlineWidth,2);assert.deepEqual(geometry(node.props.style({pressed:false})),baseline);
 node.props.onHoverIn('hover');node=h.render('Button',props);assert.equal(flatten(node.props.style({pressed:false})).backgroundColor,'#1D4ED8');
 node.props.onHoverOut('out');node.props.onBlur('blur');node=h.render('Button',props);
 assert.equal(flatten(node.props.style({pressed:false})).outlineWidth,undefined);assert.deepEqual(calls,['focus','hover','out','blur']);
});

test('semantic search composes focus/blur, keeps explicit icon colors, and locks clear on read-only fields',()=>{
 const h=harness('dark'),events=[],props={appearance:'semantic',value:'x',onClear:()=>{},onFocus:e=>events.push(e),onBlur:e=>events.push(e),leadingIcon:'magnify',leadingIconColor:'#123456',clearIconColor:'#654321'};
 let node=h.render('SearchField',props);assert.equal(node.props.children[0].props.color,'#123456');
 node.props.children[1].props.onFocus('focus');node=h.render('SearchField',props);assert.equal(flatten(node.props.children[1].props.style).outlineWidth,2);
 node.props.children[1].props.onBlur('blur');assert.deepEqual(events,['focus','blur']);
 node=h.render('SearchField',{...props,readOnly:true});assert.equal(node.props.children[1].props.readOnly,true);assert.equal(node.props.children[3].props.disabled,true);
 assert.equal(node.props.children[3].props.children.props.color,'#654321');
 const empty=h.render('SearchField',{...props,value:''});assert.equal(empty.props.children[3],null);
});
