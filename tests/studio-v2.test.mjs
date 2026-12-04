import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {test} from 'node:test';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import * as slot from '@radix-ui/react-slot';
import * as cva from 'class-variance-authority';
import * as icons from 'lucide-react';
import {inspectSarif} from '../scripts/check-codeql.mjs';
function load(file,deps={},globals={}){
 const exports={};const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code,{exports,require:name=>{if(!(name in deps))throw Error(`Unexpected dependency ${name}`);return deps[name];},process,URL,Request,Response,Headers,File,Buffer,Uint8Array,TextDecoder,TextEncoder,console,crypto:globalThis.crypto,...globals},{filename:file});return exports;
}
const next={'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status||200})}}};
const constants=load('lib/constants.ts');
const settings=load('lib/store-settings.ts',{'./constants':constants});
const bounded=load('lib/request-body.ts');
const designPolicy=load('lib/studio/project/design-policy.ts');
const parameters=load('lib/studio/project/parameters.ts',{'./design-policy':designPolicy},{structuredClone});
const publicModels=load('lib/studio/public-model.ts');
const uuid='c0000000-0000-4000-8000-000000000001',other='c0000000-0000-4000-8000-000000000002';

test('public models exclude download analytics and preserve only ordinal popularity',()=>{
 const first={id:uuid,title:'First',downloads_count:100,download_count:999,total_downloads:777,favorites_count:1},second={id:other,title:'Second',downloads_count:200,favorites_count:2};
 const result=publicModels.publicCatalogModels([first,second]);assert.equal(result[0].popularity_order,1);assert.equal(result[1].popularity_order,0);
 for(const model of result){for(const key of ['downloads_count','download_count','total_downloads'])assert.equal(Object.hasOwn(model,key),false);}
 assert.equal(first.downloads_count,100,'The private source counter is not modified');
 assert.equal(Object.hasOwn(publicModels.publicModelRelation(first),'downloads_count'),false);
 assert.equal(Object.hasOwn(publicModels.publicModelRelation([first])[0],'downloads_count'),false);
});
test('security gate resolves CodeQL extension rules and fails closed for missing metadata',()=>{
 const sarif={runs:[{tool:{driver:{name:'CodeQL'},extensions:[{name:'diff'},{name:'queries',rules:[{id:'medium',properties:{'security-severity':'5'}},{id:'high',properties:{'security-severity':'7.8'}}]}]},results:[{ruleId:'medium',rule:{toolComponent:{index:1},index:0},level:'warning'},{ruleId:'high',rule:{toolComponent:{index:1},index:1},level:'warning'}]}]};
 assert.equal(inspectSarif(sarif).length,2);
 assert.equal(inspectSarif({runs:[{tool:{driver:{name:'CodeQL'}},results:[{ruleId:'unknown',level:'warning'}]}]}).length,1);
 assert.deepEqual(inspectSarif({runs:[{tool:{driver:{name:'CodeQL'}},results:[]}]}),[]);
});
test('dedicated project worker rejects foreign origins before loading any geometry',async()=>{
 let imported=0;const messages=[],self={location:{origin:'https://am3dimpressoes.com.br'},postMessage:value=>messages.push(value)};
 load('lib/studio/project/project.worker.ts',{'./importer':{importPrintProject:async()=>{imported++;return {project:{parts:[],entries:[]}};}},'./customize':{},'./exporter':{},'../cad/exporters':{},'jszip':{},'./package':{},'./designer-package':{readPreparedDesigner:async()=>undefined}},{self});
 const data={id:1,action:'load',bytes:new Uint8Array([1]),format:'stl'};
 await self.onmessage({origin:'https://evil.invalid',data});assert.equal(imported,0);
 await self.onmessage({origin:'',data});assert.equal(imported,1);assert.equal(messages[0].ok,true);
 await self.onmessage({origin:self.location.origin,data});assert.equal(imported,2);
});
test('shared button preserves its single slotted child and accessible loading states',()=>{
 const{Button}=load('components/ui/button.tsx',{'react':React,'react/jsx-runtime':jsxRuntime,'@radix-ui/react-slot':slot,'class-variance-authority':cva,'lucide-react':icons,'@/lib/utils':{cn:(...values)=>values.filter(Boolean).join(' ')}});
 const link=renderToStaticMarkup(React.createElement(Button,{asChild:true,disabled:true},React.createElement('a',{href:'/modelos-3d'},'Modelos 3D')));
 assert.match(link,/^<a /);assert.match(link,/aria-disabled="true"/);assert.match(link,/Modelos 3D<\/a>/);
 const busy=renderToStaticMarkup(React.createElement(Button,{loading:true},'Salvar'));
 assert.match(busy,/disabled=""/);assert.match(busy,/aria-busy="true"/);assert.match(busy,/Salvar/);
});
test('settings whitelist prevents schema drift, coercions and unsafe URLs',()=>{
 assert.throws(()=>settings.validateStoreSettings({id:uuid}),/não editável/);
 assert.throws(()=>settings.validateStoreSettings({mobile_bg_color:'red'}),/Cor inválida/);
 assert.throws(()=>settings.validateStoreSettings({pickup_enabled:'false'}),/inválido/);
 assert.throws(()=>settings.validateStoreSettings({shipping_cost:-1}),/inválido/);
 for(const url of ['javascript:alert(1)','//evil.test/path','https://user:pass@example.com'])assert.throws(()=>settings.validateStoreSettings({banner_image_url:url}));
 const value=settings.validateStoreSettings({mobile_bg_color:'#101010',shipping_cost:9.9,pickup_enabled:false});
 assert.equal(value.mobile_bg_color,'#101010');assert.equal(value.pickup_enabled,false);
 assert.ok(!Object.hasOwn(settings.editableSettings({...constants.DEFAULT_SITE_SETTINGS,id:uuid,injected:true}),'injected'));
 assert.equal(settings.resolvedSettings({mobile_bg_color:null}).mobile_bg_color,constants.DEFAULT_SITE_SETTINGS.mobile_bg_color,'historical NULL values do not prevent unrelated settings from being saved');
});
test('settings API blocks unauthorized access and reports missing migration instead of replacing data',async()=>{
 let authorized=false,upserts=0;
 const chain={select:()=>chain,order:()=>chain,limit:()=>chain,maybeSingle:async()=>({data:{id:uuid,store_name:'Loja real'},error:null}),upsert:()=>{upserts++;return chain;}};
 const api=load('app/api/admin/settings/route.ts',{...next,'next/cache':{revalidatePath(){}},'@/lib/supabase-server':{requireAdminUser:async()=>({authorized,supabase:{from:()=>chain}})},'@/lib/request-body':bounded,'@/lib/store-settings':settings,'@/lib/constants':constants});
 assert.equal((await api.GET()).status,401);authorized=true;
 const result=await api.GET();assert.equal(result.status,503);assert.equal(result.body.migrationNeeded,true);
 const response=await api.PATCH(new Request('https://local.test',{method:'PATCH',body:JSON.stringify({id:uuid,store_name:'Invasão'})}));assert.equal(response.status,400);assert.equal(upserts,0);
});
test('project API never reads or mutates another owner and refuses private SVG references',async()=>{
 let owner,queryId,inserted=false;
 const chain={select:()=>chain,eq:(key,value)=>{if(key==='user_id')owner=value;if(key==='id')queryId=value;return chain;},order:()=>chain,limit:()=>chain,maybeSingle:async()=>({data:queryId===other?null:{id:uuid,user_id:uuid},error:null}),then:resolve=>resolve({data:[],error:null})};
 const db={from:()=>chain,rpc:async()=>{inserted=true;return {data:{},error:null};}};
 const region={id:'surface',modes:['raised'],maxWidthMm:20,maxHeightMm:10,minReliefMm:.2,maxReliefMm:.4,minRotationDeg:-20,maxRotationDeg:20,fonts:['real'],colors:['#000000']};
 const api=load('app/api/studio/projects/route.ts',{...next,'@/lib/studio/project/parameters':parameters,'@/lib/studio/project/vector':{sanitizeVectorSvg:()=>{throw Error('Legacy contracts must not parse inline SVG.');}},'@/lib/studio/user':{studioUser:async()=>({user:{id:uuid},db}),userRequestAllowed:()=>true},'@/lib/studio/templates':{templateAccess:async()=>({version:{id:uuid,regions:[region]}})},'@/lib/studio/server':{isUuid:v=>/^[a-f0-9-]{36}$/.test(v)},'@/lib/request-body':bounded});
 assert.equal((await api.GET(new Request('https://local.test'))).status,200);assert.equal(owner,uuid);
 assert.equal((await api.PATCH(new Request('https://local.test',{method:'PATCH',body:JSON.stringify({id:other,title:'Changed'})}))).status,404);
 const edit={regionId:'surface',mode:'raised',widthMm:8,heightMm:4,offsetX:0,offsetY:0,rotationDeg:0,reliefMm:.2,letterSpacingMm:0,font:'real',color:'#000000',text:'AM3D',svgContent:'<svg/>'};
 assert.equal((await api.POST(new Request('https://local.test',{method:'POST',body:JSON.stringify({templateVersionId:uuid,title:'Project',edits:[edit]})}))).status,400);assert.equal(inserted,false);
 const {svgContent,regionId,...fixed}=edit;Object.assign(region,{textOnly:true,defaults:fixed});
 const save=change=>api.POST(new Request('https://local.test',{method:'POST',body:JSON.stringify({templateVersionId:uuid,title:'Project',edits:[{...fixed,regionId,...change}]})}));
 assert.equal((await save({offsetX:1})).status,400);assert.equal(inserted,false,'A protected parameter never reaches the save RPC');
 assert.equal((await save({text:'Família Silva'})).status,200);assert.equal(inserted,true);
 inserted=false;assert.equal((await api.POST(new Request('https://local.test',{method:'POST',body:JSON.stringify({templateVersionId:uuid,title:'Project',edits:[{...fixed,regionId},{...fixed,regionId,text:'Outro'}]})}))).status,400);assert.equal(inserted,false);
});
test('immutable template source remains private when unpublished, except for its owner project',async()=>{
 let user=null,saved=false,active=false;
 const records={digital_template_versions:{id:uuid,template_id:uuid},digital_templates:{id:uuid,model_id:uuid,current_version_id:uuid},digital_models:{id:uuid,active:false,archived_demo:false,is_customizable:true},model_configurations:{id:uuid}};
 const db={from:table=>{const chain={select:()=>chain,eq:()=>chain,limit:()=>chain,maybeSingle:async()=>({data:table==='model_configurations'?(saved?records[table]:null):table==='digital_models'?{...records[table],active}:table==='digital_templates'?{...records[table],active}:records[table],error:null})};return chain;}};
 const api=load('lib/studio/templates.ts',{'server-only':{},'@/lib/supabase-server':{createSupabaseAdminClient:()=>db,createSupabaseServerClient:async()=>({auth:{getUser:async()=>({data:{user}})}}),getAuthorizedAdminEmail:()=> 'admin@test.invalid'},'@/lib/studio/server':{checkUserEntitlement:async()=>true}});
 assert.equal(await api.templateAccess(uuid),null);user={id:other,email:'visitor@test.invalid'};assert.equal(await api.templateAccess(uuid),null);
 saved=true;assert.ok(await api.templateAccess(uuid));saved=false;active=true;assert.ok(await api.templateAccess(uuid));
 const dto=api.publicTemplateVersion({id:uuid,source_bucket:'private',source_path:'hidden.stl',source_sha256:'a'.repeat(64),source_format:'stl',regions:[],manifest:{}});assert.ok(!JSON.stringify(dto).includes('hidden.stl'));
});
