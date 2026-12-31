/* Read-only source audit. Run: node scripts/audit-colors.cjs */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const ts = require('typescript');
const Color = require('color');
const namedColors = require('color-name');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts', 'color-audit');
fs.mkdirSync(out, {recursive: true});
const slash = value => value.replaceAll('\\', '/');
const relative = value => slash(path.relative(root, value));
const inventoryFiles = cp.execFileSync('rg', ['--files', '--hidden', '--no-ignore-vcs', '-g', '!node_modules/**', '-g', '!.git/**', '-g', '!.expo/**', '-g', '!dist/**', '-g', '!artifacts/**', '-g', '!**/build/**', '-g', '!**/.gradle/**'], {cwd: root, encoding: 'utf8'}).trim().split(/\r?\n/).map(slash);
const excluded = file => /(^|\/)(__tests__|testUtils|fixtures)(\/|$)|\.(test|spec)\.|\.d\.ts$/.test(file);
const sourceFiles = inventoryFiles.filter(file => !excluded(file) && (
  /^src\/.*\.(tsx?|jsx?|css|html|svg)$/.test(file)
  || /^(App\.tsx|index\.ts|PreviewMap\.(web|native)\.jsx|app\.json)$/.test(file)
  || /^(public|assets)\/.*\.(css|html|svg|webmanifest|js)$/.test(file)
  || /^android\/.*\.(xml|kt|java)$/.test(file)
  || file === 'scripts/generate-pwa-icons.cjs'
));
const codeFiles = sourceFiles.filter(file => /\.(tsx?|jsx?|cjs)$/.test(file));
const options = {target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, allowJs: true, skipLibCheck: true, noEmit: true, esModuleInterop: true, moduleResolution: ts.ModuleResolutionKind.NodeJs};
process.stdout.write(`Auditing ${sourceFiles.length} source/config files; resolving TypeScript color references...\n`);
const program = ts.createProgram(codeFiles.map(file => path.join(root, file)), options);
const checker = program.getTypeChecker();
const asts = codeFiles.map(file => program.getSourceFile(path.join(root, file))).filter(Boolean);
const occurrences = [], dynamic = [], directives = [], effects = [];
const seen = new Set(), dynamicSeen = new Set();
const typeCache = new Map(), flow = new Map();
const colorKey = value => /color|background|\bfill\b|\bstroke\b|accent|tint|gradient|scrim|backdrop/i.test(value);
const cssToken = /#[a-fA-F0-9]{8}(?![a-fA-F0-9])|#[a-fA-F0-9]{6}(?![a-fA-F0-9])|#[a-fA-F0-9]{4}(?![a-fA-F0-9])|#[a-fA-F0-9]{3}(?![a-fA-F0-9])|(?:rgba?|hsla?|hwb)\([^()]+\)/g;
function normalize(raw, android = false) {
  try {
    let value = raw.trim();
    if (android && /^#[a-f\d]{8}$/i.test(value)) value = `#${value.slice(3)}${value.slice(1,3)}`;
    if (android && /^#[a-f\d]{4}$/i.test(value)) value = `#${value.slice(2)}${value.slice(1,2)}`;
    const parsed = Color(value).rgb();
    const rgb = parsed.array().slice(0,3).map(Math.round);
    const alpha = Math.round(parsed.alpha() * 1e6) / 1e6;
    const base = '#' + rgb.map(channel => channel.toString(16).padStart(2,'0')).join('').toUpperCase();
    return {id: alpha === 1 ? base : `${base} @ ${alpha}`, base, alpha,
      hex: base + (alpha === 1 ? '' : Math.round(alpha * 255).toString(16).padStart(2,'0').toUpperCase()),
      css: alpha === 1 ? base : `rgba(${rgb.join(', ')}, ${alpha})`,
      family: family(parsed)};
  } catch { return null; }
}
function family(color) {
  const [h,s,l] = color.hsl().array();
  if (s < 12 || l > 98 || l < 5) return 'Neutral / white / gray / black';
  if (h < 15 || h >= 350) return 'Red';
  if (h < 45) return 'Orange / amber';
  if (h < 70) return 'Yellow';
  if (h < 165) return 'Green';
  if (h < 200) return 'Teal / cyan';
  if (h < 260) return 'Blue / navy';
  if (h < 295) return 'Purple / violet';
  return 'Pink / magenta';
}
function matches(text, allowNamed = true) {
  const found = [...text.matchAll(cssToken)].map(match => ({raw: match[0], offset: match.index}));
  if (allowNamed && /^(transparent|[a-z]+)$/i.test(text.trim()) && (text.trim().toLowerCase() in namedColors || text.trim().toLowerCase() === 'transparent')) {
    found.push({raw: text.trim(), offset: text.indexOf(text.trim())});
  }
  return found;
}
function moduleName(file) {
  if (file.startsWith('src/theme/') || file.startsWith('src/constants/')) return 'Shared theme / design tokens';
  if (file.startsWith('src/components/ui/')) return 'Shared UI controls';
  if (file.startsWith('src/layout/')) return 'App shell / navigation';
  if (file.startsWith('src/screens/salesTeam/')) return 'RM-TL / SM-TL team screens';
  if (file.startsWith('src/screens/dashboard/')) return 'Individual dashboard / shared analytics';
  if (file.startsWith('src/screens/salesCoordinator/')) return 'Sales coordination workflows';
  if (file.startsWith('src/modules/salesManager/dashboard/')) return 'Shared sales dashboard';
  if (file.startsWith('src/modules/')) return file.split('/').slice(1,3).join(' / ');
  if (file.startsWith('src/screens/auth/')) return 'Login / splash / authentication';
  if (file.startsWith('src/screens/')) return `Screen: ${path.basename(file).replace(/\.[^.]+$/, '')}`;
  if (file.startsWith('src/components/')) return 'Shared components / dialogs';
  if (file.startsWith('android/')) return 'Android native resources';
  if (file.startsWith('public/') || file === 'app.json') return 'PWA / application configuration';
  if (file.startsWith('node_modules/')) return 'Inherited React Native Paper theme';
  return 'App / supporting UI';
}
function propertyName(node) {
  return node?.name ? node.name.getText().replace(/^['"]|['"]$/g, '') : '';
}
function context(node) {
  const parts = [];
  let functionName = '';
  for (let current = node; current; current = current.parent) {
    if (ts.isJsxAttribute(current)) {
      const tag = current.parent?.parent?.tagName?.getText() ?? '';
      parts.unshift(`${tag}.${current.name.getText()}`);
    }
    if (ts.isPropertyAssignment(current)) parts.unshift(propertyName(current));
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name)) parts.unshift(current.name.text);
    if (ts.isFunctionLike(current) && current.name && !functionName) functionName = current.name.getText();
    if (parts.length >= 6) break;
  }
  return [functionName, ...parts].filter(Boolean).join(' > ') || 'Color expression';
}
function contextAllowsNamed(node) {
  if (colorKey(context(node))) return true;
  for (let current=node, depth=0; current && depth<6; current=current.parent, depth++) {
    if (ts.isVariableDeclaration(current) && colorKey(current.name.getText())) return true;
  }
  return false;
}
function location(sf, pos) {
  const {line, character} = sf.getLineAndCharacterOfPosition(Math.min(pos, sf.text.length));
  const start = sf.getPositionOfLineAndCharacter(line, 0);
  const end = sf.text.indexOf('\n', start);
  const fullLine = sf.text.slice(start, end < 0 ? undefined : end).replace(/\r$/, '');
  const center = character;
  const snippet = fullLine.length <= 500 ? fullLine : `${center > 180 ? '…' : ''}${fullLine.slice(Math.max(0,center-180),center+320)}${fullLine.length > center+320 ? '…' : ''}`;
  return {file: relative(sf.fileName), line: line+1, column: character+1, snippet};
}
function add(sf, pos, raw, kind, usage, expression, extra = {}) {
  const file = relative(sf.fileName);
  const color = normalize(raw, file.startsWith('android/') && file.endsWith('.xml'));
  if (!color) return;
  const loc = location(sf, pos);
  const key = `${loc.file}:${pos}:${color.id}:${kind}`;
  if (seen.has(key)) return;
  seen.add(key);
  occurrences.push({...color, ...loc, raw, kind, usage, expression, module: moduleName(file), ...extra});
}
function unionStrings(type) {
  if (!type) return [];
  if (type.flags & ts.TypeFlags.StringLiteral) return [type.value];
  if (type.isUnion?.()) {
    if (type.types.length > 64 || type.types.some(t => t.flags & ts.TypeFlags.String)) return [];
    return [...new Set(type.types.flatMap(unionStrings))];
  }
  return [];
}
function typeStrings(node) {
  if (typeCache.has(node)) return typeCache.get(node);
  let values=[];
  try { values=unionStrings(checker.getTypeAtLocation(node)); } catch {}
  typeCache.set(node, values);
  return values;
}
function declarationKey(symbol) {
  if (!symbol) return '';
  if (symbol.flags & ts.SymbolFlags.Alias) { try {symbol=checker.getAliasedSymbol(symbol);} catch {} }
  const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
  return declaration ? `${relative(declaration.getSourceFile().fileName)}:${symbol.getName()}` : '';
}
function parameterFlow(node) {
  if (!ts.isIdentifier(node)) return [];
  const declaration=checker.getSymbolAtLocation(node)?.valueDeclaration;
  if (!declaration || !ts.isBindingElement(declaration)) return [];
  const parameter=declaration.parent?.parent;
  if (!parameter || !ts.isParameter(parameter)) return [];
  const fn=parameter.parent;
  let name=fn.name?.getText();
  if (!name) for(let parent=fn.parent;parent;parent=parent.parent){if(ts.isVariableDeclaration(parent)){name=parent.name.getText();break;} if(ts.isFunctionLike(parent)) break;}
  const key=`${relative(declaration.getSourceFile().fileName)}:${name}`;
  return [...(flow.get(`${key}:${propertyName(declaration) || node.text}`) ?? [])];
}
function resolve(node, depth=0) {
  if (!node || depth>8) return [];
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return resolve(node.expression,depth+1);
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isArrayLiteralExpression(node)) return [...new Set(node.elements.flatMap(element=>resolve(element,depth+1)))];
  if (ts.isTemplateExpression(node)) {
    let values=[node.head.text];
    for(const span of node.templateSpans){
      const replacements=resolve(span.expression,depth+1);
      if(!replacements.length || replacements.length*values.length>256) return [];
      values=values.flatMap(prefix=>replacements.map(value=>prefix+value+span.literal.text));
    }
    return values;
  }
  if(ts.isConditionalExpression(node)) return [...new Set([...resolve(node.whenTrue,depth+1),...resolve(node.whenFalse,depth+1)])];
  if(ts.isBinaryExpression(node) && node.operatorToken.kind===ts.SyntaxKind.PlusToken){
    const a=resolve(node.left,depth+1),b=resolve(node.right,depth+1);
    return a.length*b.length<=256 ? a.flatMap(x=>b.map(y=>x+y)) : [];
  }
  const values=typeStrings(node);
  return values.length ? values : parameterFlow(node);
}
function walk(node, fn) {fn(node);ts.forEachChild(node, child=>walk(child,fn));}
// Prop forwarding exposes concrete tints such as `${accent}30` in shared cards.
for(let pass=0;pass<3;pass++) for(const sf of asts) walk(sf,node=>{
  if(!ts.isJsxOpeningElement(node) && !ts.isJsxSelfClosingElement(node)) return;
  const key=declarationKey(checker.getSymbolAtLocation(node.tagName));
  if(!key) return;
  for(const attr of node.attributes.properties){
    if(!ts.isJsxAttribute(attr) || !attr.initializer) continue;
    const values=resolve(attr.initializer).filter(value=>matches(value).length);
    if(!values.length) continue;
    const token=`${key}:${attr.name.getText()}`;
    if(!flow.has(token)) flow.set(token,new Set());
    for(const value of values) flow.get(token).add(value);
  }
});
process.stdout.write('Extracting literals, aliases, conditional colors, tints and effects...\n');
for(const sf of asts) walk(sf,node=>{
  const isLiteral=ts.isStringLiteralLike(node);
  const isTemplate=ts.isTemplateExpression(node);
  const isReference=ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
    || (ts.isIdentifier(node) && !ts.isPropertyAccessExpression(node.parent)
      && !(ts.isPropertyAssignment(node.parent) && node.parent.name===node)
      && !ts.isVariableDeclaration(node.parent) && !ts.isImportSpecifier(node.parent)
      && !ts.isBindingElement(node.parent) && !ts.isParameter(node.parent));
  if(isLiteral || isTemplate || isReference){
    const values=isLiteral ? [node.text] : resolve(node);
    let literalSearchFrom=0;
    for(const value of values.filter(value=>!isTemplate || normalize(value))) for(const match of matches(value, contextAllowsNamed(node) || value==='transparent')) {
      let offset=0;
      if(isLiteral){
        const exact=node.getText(sf).indexOf(match.raw,literalSearchFrom);
        offset=exact<0?1+match.offset:exact;
        literalSearchFrom=offset+match.raw.length;
      }
      add(sf,node.getStart(sf)+offset,match.raw,isLiteral?'literal':isTemplate?'computed template':'resolved reference',context(node),node.getText(sf));
    }
    if(isLiteral && /%23/i.test(node.text)) {
      try {for(const match of matches(decodeURIComponent(node.text),false)) add(sf,node.getStart(sf),match.raw,'encoded SVG/CSS',context(node),node.getText(sf));} catch {}
    }
  }
  if(ts.isPropertyAssignment(node) || ts.isJsxAttribute(node)) {
    const name=propertyName(node);
    const init=node.initializer;
    if(init && colorKey(name)) {
      const values=resolve(init);
      const known=values.some(value=>matches(value,true).length);
      const expression=init.getText(sf);
      if(!known && !ts.isObjectLiteralExpression(init) && !ts.isArrayLiteralExpression(init)
        && !['undefined','null','false','true'].includes(expression) && !/^['"](?:none|inherit|currentColor)['"]$/.test(expression)) {
        const loc=location(sf,init.getStart(sf));
        const key=`${loc.file}:${loc.line}:${loc.column}`;
        if(!dynamicSeen.has(key)){dynamicSeen.add(key);dynamic.push({...loc,property:name,expression,usage:context(node),module:moduleName(loc.file)});}
      }
    }
    if(init && /^(?:opacity|.*Opacity|filter|boxShadow)$/.test(name)) effects.push({...location(sf,init.getStart(sf)),property:name,expression:init.getText(sf),usage:context(node)});
    if(init && /^['"](?:none|inherit|currentColor)['"]$/.test(init.getText(sf)) && colorKey(name)) directives.push({...location(sf,init.getStart(sf)),property:name,expression:init.getText(sf),usage:context(node)});
  }
});
// CSS inside JS template strings can contain named values and filter expressions.
for(const file of sourceFiles){
  const sf=program.getSourceFile(path.join(root,file)) ?? ts.createSourceFile(path.join(root,file),fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true);
  const scanner=ts.createScanner(ts.ScriptTarget.Latest,false,ts.LanguageVariant.Standard,sf.text);
  const commentSpans=[];
  if(/\.(tsx?|jsx?|cjs)$/.test(file)) while(scanner.scan()!==ts.SyntaxKind.EndOfFileToken){if([ts.SyntaxKind.SingleLineCommentTrivia,ts.SyntaxKind.MultiLineCommentTrivia].includes(scanner.getToken())) commentSpans.push([scanner.getTokenPos(),scanner.getTextPos()]);}
  const commentAt=pos=>commentSpans.some(([a,b])=>pos>=a&&pos<b);
  for(const match of sf.text.matchAll(cssToken)) {
    if(commentAt(match.index)) continue;
    const loc=location(sf,match.index);
    if(occurrences.some(row=>row.file===file&&row.line===loc.line&&row.raw===match[0])) continue;
    const opening=sf.text.lastIndexOf('{',match.index);
    const boundary=Math.max(sf.text.lastIndexOf('}',opening),sf.text.lastIndexOf(';',opening),sf.text.lastIndexOf('`',opening));
    const selector=opening>=0?sf.text.slice(boundary+1,opening).trim().replace(/\s+/g,' '):'';
    const usage=selector.length<240 && /^(?:html|body|:root|[.#][a-zA-Z_-])/.test(selector)?`CSS selector ${selector}`:'Literal / embedded stylesheet';
    add(sf,match.index,match[0],/\.(tsx?|jsx?|cjs)$/.test(file)?'embedded CSS / string':'config / native resource',usage,match[0]);
  }
  for(const match of sf.text.matchAll(/(?:background(?:-color)?|border-color|color|fill|stroke)\s*:\s*(transparent|black|white|red|blue|green|inherit|currentColor)\b/g)) {
    const raw=match[1];if(['inherit','currentColor'].includes(raw)) continue;
    const loc=location(sf,match.index);
    if(!occurrences.some(row=>row.file===file&&row.line===loc.line&&row.raw.toLowerCase()===raw.toLowerCase())) add(sf,match.index,raw,'embedded CSS','CSS declaration',match[0]);
  }
  for(const match of sf.text.matchAll(/filter\s*:\s*([^;\n]+)/g)) effects.push({...location(sf,match.index),property:'CSS filter',expression:match[1].trim(),usage:'Computed web theme / visual filter'});
}
// Native XML resources also use color aliases instead of repeated HEX values.
const androidDefinitions=new Map();
for(const file of sourceFiles.filter(file=>file.startsWith('android/')&&file.endsWith('.xml'))){
 const text=fs.readFileSync(path.join(root,file),'utf8');
 for(const match of text.matchAll(/<color\s+name="([^"]+)"[^>]*>\s*([^<]+)\s*<\/color>/g)){
  if(!androidDefinitions.has(match[1]))androidDefinitions.set(match[1],new Set());
  androidDefinitions.get(match[1]).add(match[2].trim());
 }
}
for(const file of sourceFiles.filter(file=>file.startsWith('android/')&&file.endsWith('.xml'))){
 const sf=ts.createSourceFile(path.join(root,file),fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true);
 for(const match of sf.text.matchAll(/@color\/([\w_]+)/g)) for(const value of androidDefinitions.get(match[1])??[]){
  add(sf,match.index,value,'resolved Android resource',`Android resource ${match[0]}`,match[0]);
 }
 for(const match of sf.text.matchAll(/@android:color\/(transparent|black|white)\b/g)){
  add(sf,match.index,match[1],'Android framework color',`Android framework ${match[0]}`,match[0]);
 }
}
// React Native Paper themes are actually inherited by App.tsx; enumerate their
// exposed defaults separately rather than scanning all dependency source files.
const paperThemes={};
const paperTokens={};
new Function('require','exports',fs.readFileSync(path.join(root,'node_modules/react-native-paper/lib/commonjs/styles/themes/v3/tokens.js'),'utf8'))(
  request=>request==='react-native'?{Platform:{OS:'web',select:values=>values.web??values.default??values.ios}}:require(request),paperTokens);
for(const [name,filename] of [['MD3LightTheme','LightTheme.js'],['MD3DarkTheme','DarkTheme.js']]){
  const file=`node_modules/react-native-paper/lib/commonjs/styles/themes/v3/${filename}`;
  const exports={};
  const localRequire=request=>request==='color'?Color:request==='./tokens'?paperTokens:request==='../../fonts'?()=>({}):request==='./LightTheme'?paperThemes:require(request);
  new Function('require','exports',fs.readFileSync(path.join(root,file),'utf8'))(localRequire,exports);
  paperThemes[name]=exports[name];
  const sf=ts.createSourceFile(path.join(root,file),fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true);
  function addTheme(object,prefix){for(const [key,value] of Object.entries(object)){
    if(name==='MD3DarkTheme' && prefix==='MD3DarkTheme.colors' && ['primary','secondary','surface','surfaceVariant','background','onSurface','onBackground','outline'].includes(key)) continue;
    if(typeof value==='object' && value) addTheme(value,`${prefix}.${key}`);
    else if(typeof value==='string' && normalize(value)){
      const line=sf.text.search(new RegExp(`\\b${key}\\s*:`));
      add(sf,Math.max(0,line),value,'inherited library default',`${prefix}.${key}; App.tsx ThemeAwarePaperProvider (native dark overrides take precedence)`,`${prefix}.${key}`,{scope:name==='MD3LightTheme'?'Light / web default':'Native dark default'});
    }
  }}
  addTheme(exports[name].colors,`${name}.colors`);
}
occurrences.sort((a,b)=>a.id.localeCompare(b.id)||a.file.localeCompare(b.file)||a.line-b.line||a.column-b.column);
dynamic.sort((a,b)=>a.file.localeCompare(b.file)||a.line-b.line);
const groups=new Map();
for(const row of occurrences){if(!groups.has(row.id)) groups.set(row.id,{id:row.id,hex:row.hex,css:row.css,base:row.base,alpha:row.alpha,family:row.family,spellings:new Set(),aliases:new Set(),rows:[]});const group=groups.get(row.id);group.spellings.add(row.raw);if(row.kind==='resolved reference') group.aliases.add(row.expression);group.rows.push(row);}
const colors=[...groups.values()].map(group=>({...group,spellings:[...group.spellings].sort(),aliases:[...group.aliases].sort(),files:[...new Set(group.rows.map(row=>row.file))],modules:[...new Set(group.rows.map(row=>row.module))]}));
const countScope=row=>row.kind==='inherited library default'?'inherited':'project';
const projectIds=new Set(occurrences.filter(row=>countScope(row)==='project').map(row=>row.id));
const assets=inventoryFiles.filter(file=>/\.(png|jpe?g|webp|gif|ico|avif)$/i.test(file) && /^(assets|public|android)\//.test(file));
const summary={generatedAt:new Date().toISOString(),sourceFilesScanned:sourceFiles.length,filesWithColors:new Set(occurrences.filter(row=>countScope(row)==='project').map(row=>row.file)).size,projectColors:projectIds.size,allColorsIncludingInherited:colors.length,opaqueProjectColors:colors.filter(group=>projectIds.has(group.id)&&group.alpha===1).length,translucentProjectColors:colors.filter(group=>projectIds.has(group.id)&&group.alpha!==1).length,occurrences:occurrences.length,projectOccurrences:occurrences.filter(row=>countScope(row)==='project').length,dynamicExpressions:dynamic.length,rasterAssets:assets.length};
const csvCell=value=>`"${String(value??'').replaceAll('"','""')}"`;
function csv(name,headers,rows){fs.writeFileSync(path.join(out,name),'\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n');}
csv('all-color-usages.csv',['Color','HEX_RGBA','CSS','Alpha','Original syntax','Kind','Module / screen','File','Line','Column','Context / use','Expression','Source snippet'],occurrences.map(row=>[row.id,row.hex,row.css,row.alpha,row.raw,row.kind,row.module,row.file,row.line,row.column,row.usage,row.expression,row.snippet]));
csv('unique-colors.csv',['Color','HEX_RGBA','CSS','Family','Alpha','Source occurrences','Files','Modules / screens','Token references','Spellings'],colors.map(group=>[group.id,group.hex,group.css,group.family,group.alpha,group.rows.length,group.files.join('; '),group.modules.join('; '),group.aliases.join('; '),group.spellings.join('; ')]));
csv('dynamic-color-expressions.csv',['File','Line','Property','Context','Expression','Source snippet'],dynamic.map(row=>[row.file,row.line,row.property,row.usage,row.expression,row.snippet]));
csv('opacity-and-filter-effects.csv',['File','Line','Property','Context','Expression','Source snippet'],effects.map(row=>[row.file,row.line,row.property,row.usage,row.expression,row.snippet]));
csv('raster-asset-files.csv',['Asset path','Bytes'],assets.map(file=>[file,fs.statSync(path.join(root,file)).size]));
fs.writeFileSync(path.join(out,'color-audit.json'),JSON.stringify({summary,sourceFiles,colors,dynamic,directives,effects,assets},null,2));
const mdEscape=value=>String(value).replaceAll('|','\\|').replace(/[\r\n]/g,' ');
const fileLink=row=>`[${row.file}:${row.line}](${slash(path.join(root,row.file))}:${row.line})`;
const md=[
 '# Blueant ERP — complete source color inventory', '',
 `Generated: ${summary.generatedAt}. Snapshot of the current workspace, including uncommitted source changes.`, '',
 `**${summary.projectColors} distinct project colors**, including ${summary.opaqueProjectColors} opaque values and ${summary.translucentProjectColors} transparency variants, across ${summary.filesWithColors} files. ${summary.sourceFilesScanned} source/config files scanned. ${summary.projectOccurrences} project color occurrences and resolved references.`, '',
 '## Scope and interpretation', '',
 '- Covers current application source, shared tokens, inline styles, chart series, gradients, shadows, overlays, authentication, navigation, all screen modules, web CSS, PWA configuration, Android resources and the PWA icon generator.',
 '- Includes resolved palette/theme aliases and statically resolvable conditional colors and prop-driven transparency templates. Repeated occurrences are retained, even when a color is used only once.',
 '- React Native Paper inherited theme colors are listed separately as library defaults. A default being available does not mean every component renders it; explicit props and native-dark overrides win.',
 '- Source locations describe authored values, not a runtime screenshot or proof that every branch is currently displayed. Inactive screen variants and fallback definitions remain listed.',
 '- Dark-mode CSS applies inversion, hue rotation, saturation and brightness. Its displayed pixels can differ from source HEX; the effect formulas are in opacity-and-filter-effects.csv.',
 '- Alpha values are kept numerically distinct. HEX_RGBA is an 8-bit approximation of alpha; CSS and Alpha retain the exact declared decimal. Android XML ARGB literals are converted to RGBA for comparison.',
 '- Dynamic runtime colors, OS-native colors, map-provider tiles, animations and generic component props cannot all be reduced to one fixed HEX. Every detected unresolved color expression is included in its own ledger.',
 '- Raster artwork/photos contain additional pixel colors (including antialiasing); those are not UI palette declarations. Every raster asset path is supplied in raster-asset-files.csv. Generated builds, dependency internals other than the inherited Paper palette, tests, fixtures and audit output are excluded from project totals.', '',
 '## Core shared tokens', '', '| Token | Value | Definition |', '|---|---|---|',
];
for(const file of ['src/theme/designTokens.ts','src/theme/colors.ts','src/constants/shellColors.ts','src/theme/ThemeProvider.tsx']){
 const sf=program.getSourceFile(path.join(root,file));
 walk(sf,node=>{if(ts.isVariableDeclaration(node)&&['palette','colors','shellColors','darkPalette'].includes(node.name.getText(sf))){walk(node,part=>{if(ts.isPropertyAssignment(part)){for(const value of resolve(part.initializer)) for(const match of matches(value,true)){const loc=location(sf,part.getStart(sf));md.push(`| ${node.name.getText(sf)}.${propertyName(part)} | ${mdEscape(match.raw)} | ${fileLink(loc)} |`);}}});}});
}
md.push('', '## Every color and every recorded use', '', 'Definitions, references, fallbacks and inherited values are identified in the Kind column. Each location includes the local style/property context. The CSV contains the corresponding complete source snippet.', '');
for(const group of colors){
 md.push(`### ${group.id}`, '', `**Family:** ${group.family}. **CSS:** \`${group.css}\`. **Files:** ${group.files.length}. **Recorded occurrences:** ${group.rows.length}.`, '', `**Original forms:** ${group.spellings.map(value=>'`'+value+'`').join(', ')}.`, '', '| Location | Module / screen | Use / context | Kind |', '|---|---|---|---|');
 for(const row of group.rows) md.push(`| ${fileLink(row)} | ${mdEscape(row.module)} | ${mdEscape(row.usage)} | ${row.kind} |`);
 md.push('');
}
md.push('## Unresolved or runtime-dependent color expressions', '', '| Location | Property / use | Expression |', '|---|---|---|');
for(const row of dynamic) md.push(`| ${fileLink(row)} | ${mdEscape(row.usage)} | ${mdEscape(row.expression)} |`);
fs.writeFileSync(path.join(out,'FULL-COLOR-INVENTORY.md'),md.join('\n')+'\n');
const safeJSON=JSON.stringify({summary,colors:colors.map(group=>({...group,rows:group.rows.map(row=>({...row,absolutePath:slash(path.join(root,row.file))}))})),dynamic,effects}).replaceAll('<','\\u003c');
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blueant ERP color inventory</title>
<style>body{font:14px system-ui,sans-serif;color:#17233b;background:#f5f7fb;margin:0}header{padding:28px 32px;background:#fff;border-bottom:1px solid #dce3ed}h1{margin:0 0 10px}p{line-height:1.6}.bar{position:sticky;top:0;z-index:2;padding:14px 32px;display:flex;gap:10px;background:#eff4fc;border-bottom:1px solid #dce3ed;flex-wrap:wrap}input{flex:1;min-width:240px}input,select,button{padding:10px;border:1px solid #b6c5da;border-radius:7px;background:white;font:inherit}main{padding:20px 32px}.color{background:white;border:1px solid #dce3ed;border-radius:9px;margin:10px 0;padding:14px}summary{cursor:pointer;display:flex;align-items:center;gap:14px}.swatch{width:48px;height:34px;border-radius:5px;border:1px solid #bcc6d5;flex-shrink:0;background-image:linear-gradient(45deg,#d9dfe9 25%,transparent 25%),linear-gradient(-45deg,#d9dfe9 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d9dfe9 75%),linear-gradient(-45deg,transparent 75%,#d9dfe9 75%);background-size:12px 12px;background-position:0 0,0 6px,6px -6px,-6px 0}.swatch span{display:block;width:100%;height:100%}.meta{color:#62728a;font-size:12px}.title{font-weight:700}.uses{overflow:auto}table{border-collapse:collapse;width:100%;margin-top:14px}th,td{text-align:left;padding:9px;border-bottom:1px solid #e8edf5;vertical-align:top;font-size:12px}th{background:#f3f6fc}code{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#2059ba}#status{margin-right:auto;align-self:center}.note{max-width:1100px}.details{margin-top:20px}.color summary::marker{display:none}</style>
<header><h1>Blueant ERP — full color inventory</h1><p>${summary.projectColors} project colors · ${summary.projectOccurrences.toLocaleString()} project occurrences · ${summary.filesWithColors} files · ${summary.allColorsIncludingInherited} colors including inherited library defaults</p><p class="note">Every source occurrence includes its file, line, property context and snippet. Alpha variants stay separate. Source colors can be transformed by dark-mode filters. Raster pixels, system colors and map tiles are outside the fixed UI palette; asset paths and dynamic formulas are supplied in the companion CSV files.</p><p><a href="FULL-COLOR-INVENTORY.md">Full text report</a> · <a href="all-color-usages.csv">All usages CSV</a> · <a href="unique-colors.csv">Unique colors CSV</a> · <a href="dynamic-color-expressions.csv">Runtime expressions</a> · <a href="opacity-and-filter-effects.csv">Opacity / filters</a> · <a href="raster-asset-files.csv">Raster assets</a></p></header>
<div class="bar"><input id="query" aria-label="Search colors and locations" placeholder="Search HEX, screen, filename, token or style property"><select id="family"><option value="">All color families</option></select><select id="scope"><option value="">All scopes</option><option value="project">Project source</option><option value="library">Inherited library defaults</option></select><button id="expand">Expand matches</button><button id="collapse">Collapse</button><span id="status"></span></div><main id="content"></main>
<script>const audit=${safeJSON};const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const content=document.getElementById('content'),query=document.getElementById('query'),family=document.getElementById('family'),scope=document.getElementById('scope');for(const name of [...new Set(audit.colors.map(c=>c.family))].sort())family.add(new Option(name,name));function render(){const q=query.value.trim().toLowerCase();let shown=0,uses=0;content.innerHTML=audit.colors.filter(c=>(!family.value||c.family===family.value)&&(!scope.value||c.rows.some(r=>scope.value==='library'?r.kind==='inherited library default':r.kind!=='inherited library default'))&&(!q||JSON.stringify(c).toLowerCase().includes(q))).map(c=>{shown++;uses+=c.rows.length;return '<details class="color"><summary><div class="swatch"><span style="background:'+E(c.css)+'"></span></div><div><span class="title">'+E(c.id)+'</span><div class="meta">'+E(c.family)+' · '+c.rows.length+' occurrences · '+c.files.length+' files</div></div></summary><p><code>'+E(c.spellings.join(' | '))+'</code></p><div class="uses"><table><thead><tr><th>Location</th><th>Screen / area</th><th>Use / context</th><th>Kind</th><th>Source snippet</th></tr></thead><tbody>'+c.rows.map(r=>'<tr><td><code>'+E(r.file)+':'+r.line+'</code></td><td>'+E(r.module)+'</td><td>'+E(r.usage)+'</td><td>'+E(r.kind)+'</td><td><code>'+E(r.snippet)+'</code></td></tr>').join('')+'</tbody></table></div></details>'}).join('');document.getElementById('status').textContent=shown+' colors / '+uses+' occurrences';}query.addEventListener('input',render);family.addEventListener('change',render);scope.addEventListener('change',render);document.getElementById('expand').onclick=()=>document.querySelectorAll('details').forEach(d=>d.open=true);document.getElementById('collapse').onclick=()=>document.querySelectorAll('details').forEach(d=>d.open=false);render();</script></html>`;
fs.writeFileSync(path.join(out,'COLOR-INVENTORY.html'),html);
fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
process.stdout.write(JSON.stringify(summary,null,2)+'\n');
process.stdout.write(`Reports written to ${relative(out)}\n`);
