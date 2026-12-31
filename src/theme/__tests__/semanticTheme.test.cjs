const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadTs}=require('../../screens/salesTeam/__tests__/loadTs.cjs');
const tokens=loadTs('src/theme/designTokens.ts');
const adapters=loadTs('src/theme/themeAdapters.ts');
const approval=JSON.parse(fs.readFileSync('docs/design-system/proposed-tokens.json','utf8'));

test('runtime tokens pass every approved contrast pairing, including alpha-composited status surfaces',()=>{
 const rgb=value=>value.startsWith('#')?[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)):(value.match(/[\d.]+/g)||[]).map(Number);
 const luminance=channels=>channels.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 const rows=fs.readFileSync('docs/design-system/contrast-checks.csv','utf8').trim().split(/\r?\n/).slice(1);
 for(const line of rows){
  const fields=line.match(/("[^"]*"|[^,]+)(,|$)/g).map(v=>v.replace(/,$/,'').replace(/^"|"$/g,''));
  const [mode,label,fgRole,,bgRole,,base,,required]=fields;
  const colors=tokens.resolveSemanticTheme(mode).colors;
  const fg=rgb(colors[fgRole]);let bg=rgb(colors[bgRole]);
  if(bg.length===4){const under=rgb(base);bg=bg.slice(0,3).map((v,i)=>v*bg[3]+under[i]*(1-bg[3]));}
  const a=luminance(fg),b=luminance(bg);
  assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=Number(required),`${mode}: ${label}`);
 }
 assert.equal(rows.length,44);
});

test('migrated components and adapters introduce no independent hex or rgba palette',()=>{
 for(const file of ['src/components/ui/Button.tsx','src/components/ui/SearchField.tsx','src/components/ui/Surface.tsx','src/theme/componentAppearance.ts','src/theme/themeAdapters.ts','src/theme/SemanticThemeProvider.tsx']){
  assert.doesNotMatch(fs.readFileSync(file,'utf8'),/#[0-9a-f]{3,8}\b|rgba?\(/i,file);
 }
});

test('both immutable typed theme maps match all 29 approved roles and resolve stably',()=>{
 for(const mode of ['light','dark']){
  const theme=tokens.resolveSemanticTheme(mode);
  assert.deepEqual(theme.colors,approval[mode]);assert.equal(Object.keys(theme.colors).length,29);
  assert.equal(theme,tokens.resolveSemanticTheme(mode));assert.ok(Object.isFrozen(theme));assert.ok(Object.isFrozen(theme.colors));
 }
 assert.throws(()=>tokens.resolveSemanticTheme('unknown'),/Unknown/);
});

test('legacy palette, geometry, shell and color facades retain their values',()=>{
 assert.equal(tokens.palette.primary,'#2563EB');assert.equal(tokens.palette.success,'#16A34A');
 assert.deepEqual(tokens.controlTokens.sizes,{small:{minHeight:34,paddingHorizontal:10,paddingVertical:6},medium:{minHeight:40,paddingHorizontal:12,paddingVertical:8},large:{minHeight:52,paddingHorizontal:18,paddingVertical:12}});
 const {colors}=loadTs('src/theme/colors.ts');const {shellColors}=loadTs('src/constants/shellColors.ts');
 assert.equal(colors.secondary,'#1E293B');assert.equal(colors.overlay,'rgba(15, 23, 42, 0.72)');
 assert.equal(shellColors.topBarBackground,'#E8EEFF');assert.equal(shellColors.sidebarBackground,'#E6EEFF');
 assert.equal(shellColors.sidebarAccentBorder,'rgba(37, 99, 235, 0.24)');
});

test('legacy-filtered web roots resolve light sources while native and isolated roots resolve dark tokens',()=>{
 assert.equal(tokens.resolveRenderTheme('dark','web',true).mode,'light');
 assert.equal(tokens.resolveRenderTheme('dark','web',false).mode,'dark');
 for(const platform of ['ios','android'])assert.equal(tokens.resolveRenderTheme('dark',platform,true).mode,'dark');
 assert.equal(adapters.webThemeVariables('dark',true)['--blueant-surface-default'],'#FFFFFF');
 assert.equal(adapters.webThemeVariables('dark',false)['--blueant-surface-default'],'#204574');
 assert.equal(Object.keys(adapters.webThemeVariables('light')).length,29);
});

const light={dark:false,version:3,colors:{primary:'vendor-primary',surface:'vendor-surface',elevation:{level1:'vendor-elevation'}},fonts:{bodyMedium:{fontSize:14}},animation:{scale:1}};
const dark={...light,dark:true,colors:{...light.colors,primary:'vendor-dark'}};
test('production Paper compatibility returns the old web/light object and identical native-dark overrides',()=>{
 assert.equal(adapters.resolvePaperTheme(light,dark,'light','web'),light);
 assert.equal(adapters.resolvePaperTheme(light,dark,'dark','web'),light);
 const result=adapters.resolvePaperTheme(light,dark,'dark','android');
 assert.equal(result.colors.primary,'#60A5FA');assert.equal(result.colors.secondary,'#A78BFA');
 assert.equal(result.colors.surface,'#204574');assert.equal(result.colors.background,'#18365F');
 assert.equal(result.colors.onSurface,'#F1F6FF');assert.equal(result.colors.outline,'#41658F');
 assert.equal(result.fonts,dark.fonts);assert.equal(result.animation,dark.animation);
});

test('opt-in Paper and web adapters use the same semantic source without changing fonts or density',()=>{
 for(const mode of ['light','dark']){
  const result=adapters.resolvePaperTheme(light,dark,mode,'web','semantic',false);
  const theme=tokens.resolveSemanticTheme(mode);
  assert.equal(result.colors.surface,theme.colors['surface.default']);
  assert.equal(result.colors.primary,theme.colors['brand.primary']);
  assert.equal(result.colors.error,theme.colors['status.error.text']);
  assert.equal(result.colors.outline,theme.colors['border.control']);
  assert.equal(result.dark,mode==='dark');assert.equal(result.fonts,light.fonts);
 }
 assert.equal(adapters.resolvePaperTheme(light,dark,'dark','web','semantic',true).dark,false);
});

function harness(platform='web',stored='dark'){
 const states=[],effects=[],writes=[];let cursor=0;
 const react={createContext:value=>({value,Provider:'ContextProvider'}),useContext:context=>context.value,
  useState:initial=>{const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];},useEffect:fn=>effects.push(fn),useMemo:fn=>fn()};
 const oldWindow=global.window,oldDocument=global.document;
 let style;global.window={localStorage:{getItem:()=>stored,setItem:(...args)=>writes.push(args)}};
 global.document={documentElement:{dataset:{}},getElementById:()=>style,createElement:()=>({}),head:{appendChild:node=>style=node}};
 const module=loadTs('src/theme/ThemeProvider.tsx',{react,'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},'react-native':{Platform:{OS:platform}},'expo-secure-store':{getItemAsync:async()=>stored,setItemAsync:async(...args)=>writes.push(args)}});
 return{...module,effects,writes,render:()=>{cursor=0;return module.ThemeProvider({children:'existing-content'});},style:()=>style,restore:()=>{global.window=oldWindow;global.document=oldDocument;}};
}
test('existing provider keeps stored mode, toggle/persistence and darkPalette exports while gating web tokens',()=>{
 const h=harness();try{
  const tree=h.render(),value=tree.props.value;
  assert.equal(value.mode,'dark');assert.equal(value.isDark,true);assert.equal(value.ready,true);
  assert.equal(value.semanticTheme.mode,'light');assert.deepEqual(h.darkPalette,tokens.legacyDarkPalette);
  const scope=tree.props.children;assert.equal(scope.props.webStrategy,'legacy-filtered');
  const webStyles=scope.props.children[0];webStyles.type(webStyles.props);h.effects.at(-1)();
  assert.ok(h.style().textContent.includes('--blueant-surface-default: #FFFFFF;'));
  assert.ok(h.style().textContent.includes('filter: '+tokens.legacyThemeValues.web.rootFilter));
  value.toggleMode();assert.deepEqual(h.writes.at(-1),['blueant.themeMode','light']);
  assert.equal(h.render().props.value.mode,'light');
 }finally{h.restore();}
});

test('native provider reads SecureStore and preserves its existing async ready transition',async()=>{
 const h=harness('android','dark');try{
  let tree=h.render();assert.equal(tree.props.value.ready,false);h.effects[0]();
  await new Promise(resolve=>setImmediate(resolve));tree=h.render();
  assert.equal(tree.props.value.ready,true);assert.equal(tree.props.value.mode,'dark');assert.equal(tree.props.value.semanticTheme.mode,'dark');
  tree.props.value.setMode('light');assert.deepEqual(h.writes.at(-1),['blueant.themeMode','light']);
 }finally{h.restore();}
});
