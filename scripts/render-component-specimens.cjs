// Builds static snapshots from the actual RN components, not an HTML restyling.
// It does not start the app, register routes, or change the application entry.
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const ReactDOMServer=require('react-dom/server');
const native=require('react-native-web');
const root=path.resolve(__dirname,'..');
const cache=new Map();
function load(filename){
 const file=path.resolve(root,filename);
 if(cache.has(file))return cache.get(file);
 const exports={};cache.set(file,exports);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const localRequire=name=>{
  if(name==='react-native')return native;
  // No icon instance is needed by the static empty-query specimens. The real
  // Paper Icon remains untouched in the app; native icon-font loading is not SSR.
  if(name==='react-native-paper')return {Icon:()=>null};
  if(!name.startsWith('.'))return require(name);
  const base=path.resolve(path.dirname(file),name);
  const resolved=[base+'.ts',base+'.tsx',base+'.js',base].find(candidate=>fs.existsSync(candidate)&&fs.statSync(candidate).isFile());
  if(!resolved)throw new Error('Cannot resolve '+name);
  return resolved.endsWith('.json')?JSON.parse(fs.readFileSync(resolved,'utf8')):load(resolved);
 };
 new Function('require','exports',code)(localRequire,exports);return exports;
}
const {ComponentSpecimens}=load('src/theme/specimens/ComponentSpecimens.tsx');
const chrome=load('src/theme/designTokens.ts').resolveSemanticTheme('light').colors;
const views=['light','dark'].map(mode=>`<section id="${mode}">${ReactDOMServer.renderToStaticMarkup(React.createElement(ComponentSpecimens,{mode}))}</section>`).join('\n');
const sheet=native.StyleSheet.getSheet();
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blueant ERP — implemented component before/after</title><style>${sheet.textContent}\nbody{margin:0;font-family:system-ui,sans-serif}header{padding:18px 24px;background:${chrome['surface.default']};color:${chrome['text.primary']};border-bottom:1px solid ${chrome['border.subtle']}}h1{font-size:20px;margin:0 0 8px}p{font-size:13px;line-height:1.5;margin:4px 0}a{color:${chrome['status.info.text']}}</style><header><h1>Implemented first slice · before / after</h1><p>Static React Native Web renders of the actual shared components. Geometry is identical across each pair.</p><p><a href="#light">Light mode</a> · <a href="#dark">Dark mode</a></p><p>Snapshots do not hydrate React event handlers. Controlled values, refs, clicks, focus/hover and disabled/loading transitions are covered by the component tests. The TSX specimen supports these interactions when mounted in an isolated RN/Web host. Icon-font glyph rendering is outside this static snapshot.</p></header>${views}</html>`;
const output=path.join(root,'artifacts/design-system/PHASE-3-BEFORE-AFTER.html');
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,html);
console.log('Rendered actual light/dark component specimens to '+path.relative(root,output));
