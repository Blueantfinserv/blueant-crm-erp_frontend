const { withUiModules, uiTestTokens } = require('../../testUtils/uiTestModules.cjs');
﻿const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('src/screens/CrmOnboardingScreen.tsx','utf8');
const parsed = ts.createSourceFile('CrmOnboardingScreen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const wanted = new Set(['localToday','emptyForm','CLIENT_FORM_REQUIRED_FIELDS','sanitizeClientAssignmentForm','hasClientDraftData','DATE_FORM_FIELDS','CLIENT_SECTION_INTRO','CLIENT_LOCATIONS','CLIENT_PROFESSIONS','LEAD_REQUIRED_FIELDS','CRM_ASSIGNMENT_TARGETS','CRM_LEGACY_ASSIGNMENT_TARGETS','CRM_KNOWN_ASSIGNMENT_TARGETS']);
const snippets=parsed.statements.filter(node=>ts.isVariableStatement(node)&&node.declarationList.declarations.some(declaration=>wanted.has(declaration.name.getText(parsed)))||ts.isFunctionDeclaration(node)&&node.name?.text==='AssignForm').map(node=>node.getText(parsed));
const compiled=ts.transpileModule(snippets.join('\n')+'\nexports.api={emptyForm,sanitizeClientAssignmentForm,hasClientDraftData,AssignForm,CLIENT_FORM_REQUIRED_FIELDS,CRM_ASSIGNMENT_TARGETS,CRM_LEGACY_ASSIGNMENT_TARGETS,CRM_KNOWN_ASSIGNMENT_TARGETS};',{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const element=(type,props)=>({type,props});
const exportsObject={};
new Function('exports','require','ScrollView','View','Text','TextInput','Icon','Pressable','ActivityIndicator','Picker','Field','Select','DateField','DocumentUploadField','styles','useCrmStyles','palette','fontTokens',compiled)(
 exportsObject,withUiModules(()=>({jsx:element,jsxs:element,Fragment:'Fragment'})),'ScrollView','View','Text','TextInput','Icon','Pressable','ActivityIndicator',{Item:'PickerItem'},'Field','Select','DateField','DocumentUploadField',{},()=>({}),uiTestTokens.palette,uiTestTokens.fontTokens
);
const {emptyForm,sanitizeClientAssignmentForm,hasClientDraftData,AssignForm,CLIENT_FORM_REQUIRED_FIELDS,CRM_ASSIGNMENT_TARGETS,CRM_LEGACY_ASSIGNMENT_TARGETS,CRM_KNOWN_ASSIGNMENT_TARGETS}=exportsObject.api;
const dirty=()=>({...emptyForm(),clientName:'Example Client',mobileNumber:'9876543210',clinicAddress:'Meeting address',panNumber:'ABCDE1234F',dateOfBirth:'1985-03-02',salesPersonEmployeeCode:'RM1',
 email:'STALE_EMAIL',alternateMobileNumber:'9876500000',familyDetails:'STALE_FAMILY',actualDateOfBirth:'1999-01-01',motherName:'STALE_MOTHER',nomineeName:'STALE_NOMINEE',panDocumentReference:'STALE_FILE',panDocumentName:'old.pdf',remarks:'STALE_REMARKS'});
function nodes(tree){const result=[];function visit(node){if(Array.isArray(node))return node.forEach(visit);if(!node||typeof node!=='object')return;result.push(node);visit(node.props?.children);}visit(tree);return result;}
function render(form,kind='Client',section='basic'){
 return nodes(AssignForm({form,kind,section,targets:[],assigning:false,canSubmit:false,message:null,dark:false,onChange(){},onSubmit(){}}));
}
test('old assignment drafts keep required values and clear every currently blocked field',()=>{
 const original=dirty(),before=structuredClone(original),clean=sanitizeClientAssignmentForm(original);
 for(const key of CLIENT_FORM_REQUIRED_FIELDS) assert.equal(clean[key],original[key]);
 assert.equal(clean.salesPersonEmployeeCode,'RM1');
 for(const key of Object.keys(clean))if(!CLIENT_FORM_REQUIRED_FIELDS.includes(key)&&!['salesPersonEmployeeCode','assignedAt'].includes(key))assert.equal(clean[key],'',key);
 assert.deepEqual(original,before,'Cleaning the draft must not alter source profile objects');
 assert.equal(clean.dateOfBirth,'1985-03-02');
 assert.equal(hasClientDraftData(clean),true);
});
test('dirty persisted drafts stay clean on save, reload and merge, and blocked-only drafts are empty',()=>{
 const saved=JSON.stringify({form:sanitizeClientAssignmentForm(JSON.parse(JSON.stringify({form:dirty()})).form)});
 assert.ok(!saved.includes('STALE_'));
 const restored=sanitizeClientAssignmentForm(JSON.parse(saved).form);
 const updated=sanitizeClientAssignmentForm({...restored,email:'STALE_EMAIL',familyDetails:'STALE_FAMILY',clientName:'Edited Name'});
 assert.equal(updated.clientName,'Edited Name');assert.equal(updated.email,'');assert.equal(updated.familyDetails,'');
 assert.equal(hasClientDraftData(sanitizeClientAssignmentForm({email:'old',familyDetails:'old'})),false);
 assert.equal(sanitizeClientAssignmentForm({officeAddress:'Legacy meeting address'}).clinicAddress,'Legacy meeting address');
});
test('blocked basic, family, date and document inputs display blank even when given a dirty draft',()=>{
 const basic=render(dirty());
 const email=basic.find(node=>node.type==='Field'&&node.props.label==='Email').props.children;
 assert.equal(email.props.value,'');assert.equal(email.props.editable,false);assert.equal(email.props.autoComplete,'off');
 const clientName=basic.find(node=>node.type==='Field'&&node.props.label==='Client Name *').props.children;
 assert.equal(clientName.props.value,'Example Client');assert.equal(clientName.props.editable,true);
 const family=render(dirty(),'Client','family').find(node=>node.type==='TextInput');
 assert.equal(family.props.value,'');assert.equal(family.props.editable,false);
 const personal=render(dirty(),'Client','personal');
 const actualDob=personal.find(node=>node.type==='Field'&&node.props.label==='Actual Date of Birth').props.children;
 assert.equal(actualDob.props.value,'');assert.equal(actualDob.props.disabled,true);
 const docs=render(dirty(),'Client','documents').filter(node=>node.type==='DocumentUploadField');
 assert.equal(docs.length,6);assert.ok(docs.every(node=>node.props.documentReference===''&&node.props.documentName===''));
});
test('lead assignment remains editable and preserves its optional contact values',()=>{
 const basic=render(dirty(),'Lead');
 const email=basic.find(node=>node.type==='Field'&&node.props.label==='Email').props.children;
 assert.equal(email.props.value,'STALE_EMAIL');assert.equal(email.props.editable,true);
});
test('MS0508 is no longer assignable, remains recognized in legacy records, and Shachi stays assignable',()=>{
 assert.equal(CRM_ASSIGNMENT_TARGETS.some(target=>target.employeeCode==='MS0508'),false);
 assert.deepEqual(CRM_LEGACY_ASSIGNMENT_TARGETS.map(target=>target.employeeCode),['MS0508']);
 assert.ok(CRM_KNOWN_ASSIGNMENT_TARGETS.some(target=>target.employeeCode==='MS0508'));
 assert.ok(CRM_ASSIGNMENT_TARGETS.some(target=>target.employeeCode==='ST3007'&&target.fullName==='Shachi Tomar'));
});
