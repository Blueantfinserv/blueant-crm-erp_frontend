const { withUiModules } = require('../../testUtils/uiTestModules.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness({missingId=false,denied=false}={}){
 const slots=[],effects=[],calls=[];let cursor=0;
 const react={useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(initial){const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i];},useMemo:fn=>fn(),useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old[j])){slots[i]=deps;effects.push(fn);}}};
 let family={familyCode:'F1',familyName:'Family',familyHeadClientId:1,members:[{clientId:1,clientCode:'C1',clientName:'Head',isFamilyHead:true},{...(missingId?{}:{clientId:2}),clientCode:'C2',clientName:'Member',relationshipToHead:'CHILD'}]};
 const api={getFamilyClientProfile:async code=>({id:code==='C1'?1:2,clientCode:code,clientName:code==='C1'?'Head':'Member',familyCode:'F1'}),getFamily:async()=>family,getEligibleFamilyHeads:async()=>[],getFamilyHeadHistory:async()=>[],removeFamilyMember:async(code,id,reason)=>{calls.push([code,id,reason]);if(denied)throw Error('Access Denied');family={...family,members:family.members.filter(m=>m.clientCode!=='C2')};return family;}};
 class Value{constructor(v){this.value=v;}interpolate(){return this.value;}stopAnimation(){}setValue(v){this.value=v;}}
 const native={StyleSheet:{create:x=>x,absoluteFillObject:{}},useWindowDimensions:()=>({width:1300,height:900}),Animated:{Value,View:'AnimatedView',timing:(v,options)=>({start:()=>{v.value=options.toValue;}})},Easing:{out:x=>x,cubic:x=>x},View:'View',Text:'Text',Pressable:'Pressable',Modal:'Modal',ScrollView:'ScrollView',TextInput:'TextInput',ActivityIndicator:'ActivityIndicator'};
 const filename=path.join(__dirname,'../CrmFamilyManager.tsx'),exports={};
 const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const jsx=(type,props)=>({type,props:props||{}});
 new Function('require','exports',code)(withUiModules(name=>name==='react'?react:name==='react/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'Fragment'}:name==='react-native'?native:name==='react-native-paper'?{Icon:'Icon'}:name==='expo-linear-gradient'?{LinearGradient:'Gradient'}:name==='@react-native-picker/picker'?{Picker:{Item:'PickerItem'}}:name.endsWith('/crmAssignment')?{crmAssignmentApi:api}:name.endsWith('/ThemeProvider')?{useAppTheme:()=>({isDark:false}),darkPalette:{}}:name.endsWith('/theme')?{theme:{colors:{surface:'#fff',border:'#ddd',text:'#111',muted:'#555'},shadow:{card:{}}}}:{}),exports);
 const render=()=>{cursor=0;const tree=exports.CrmFamilyManager({clientCode:'C1',clientName:'Head',onClose:()=>{},embedded:true});effects.splice(0).forEach(fn=>fn());return tree;};
 return{render,calls};
}
function find(node,label){if(!node||typeof node!=='object')return null;if(node.props?.accessibilityLabel===label)return node;for(const child of [node.props?.children??[]].flat(Infinity)){const result=find(child,label);if(result)return result;}return null;}
function confirmation(node){if(!node||typeof node!=='object')return null;if(node.type==='Modal'&&node.props.visible&&find(node,'Confirm remove family member'))return node;for(const child of [node.props?.children??[]].flat(Infinity)){const result=confirmation(child);if(result)return result;}return null;}
test('hover Remove click opens confirmation and confirm sends one DELETE then removes member row',async()=>{
 const h=harness();h.render();await tick();let tree=h.render();
 assert.equal(find(tree,'Family member Member').type,'View');
 find(tree,'Family member Member').props.onPointerEnter();
 find(tree,'Remove Member from Family').props.onPress({stopPropagation(){}});tree=h.render();
 assert.ok(confirmation(tree));assert.equal(h.calls.length,0);
 find(tree,'Reason for removing member (optional)').props.onChangeText('Mistake');tree=h.render();
 const confirm=find(tree,'Confirm remove family member').props.onPress;confirm();confirm();await tick();
 assert.deepEqual(h.calls,[['F1',2,'Mistake']]);assert.equal(find(h.render(),'Family member Member'),null);
});
test('missing clientId no longer silently disables Remove; client code resolves ID before DELETE',async()=>{
 const h=harness({missingId:true});h.render();await tick();let tree=h.render();
 assert.equal(find(tree,'Remove Member from Family').props.disabled,false);
 find(tree,'Remove Member from Family').props.onPress({stopPropagation(){}});tree=h.render();
 find(tree,'Confirm remove family member').props.onPress();await tick();assert.equal(h.calls[0][1],2);
});
test('cancel sends no DELETE; backend failure retains confirmation and row with visible error',async()=>{
 const h=harness({denied:true});h.render();await tick();let tree=h.render();
 find(tree,'Remove Member from Family').props.onPress({stopPropagation(){}});tree=h.render();find(tree,'Cancel removing family member').props.onPress();assert.equal(h.calls.length,0);
 find(h.render(),'Remove Member from Family').props.onPress({stopPropagation(){}});tree=h.render();find(tree,'Confirm remove family member').props.onPress();await tick();tree=h.render();
 assert.ok(confirmation(tree));assert.ok(find(tree,'Family member Member'));assert.ok(JSON.stringify(tree).includes('Access Denied'));
});
