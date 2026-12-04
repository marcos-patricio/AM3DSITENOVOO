import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import {projectRuntime} from './helpers/project-runtime.mjs';
const runtime=await projectRuntime();after(()=>runtime.close());
const policy=await runtime.load('parameters'),custom=await runtime.load('customize'),pack=await runtime.load('package'),factory=await runtime.load('polaroid'),importer=await runtime.load('importer'),exporter=await runtime.load('exporter');
test('text-only versions reject changed geometry parameters and preserve the trusted contract',()=>{
 const region={id:'r',modes:['replace'],fonts:['DejaVuSans-Bold'],colors:['#D92332'],maxWidthMm:50,maxHeightMm:7,minReliefMm:.4,textOnly:true,defaults:{text:'Feliz Natal'}};
 const edit=policy.regionDefaultEdit(region);policy.validateEditPolicy(region,{...edit,text:'Família Silva'});
 for(const change of [{offsetX:1},{reliefMm:.6},{widthMm:55},{mode:'raised'},{color:'#ffffff'},{svgContent:'<svg/>'},{text:''},{text:'Ana\nPedro'},{targetPartId:'forged'}])assert.throws(()=>policy.validateEditPolicy(region,{...edit,...change}));
});

test('worker client drops superseded queued generations instead of building every keystroke',async()=>{
 const previous=globalThis.Worker;let worker;
 class FakeWorker{sent=[];constructor(){worker=this;}postMessage(value){this.sent.push(value);}terminate(){}}
 globalThis.Worker=FakeWorker;const {ProjectWorkerClient}=await runtime.load('client');const client=new ProjectWorkerClient();
 try{
  const first=client.edit([],[]),second=client.edit([],[]),last=client.edit([],[]);
  await assert.rejects(second,/substituída/);assert.equal(worker.sent.length,1);
  worker.onmessage({data:{id:worker.sent[0].id,ok:true,result:{parts:[],warnings:[]}}});await first;assert.equal(worker.sent.length,2);
  worker.onmessage({data:{id:worker.sent[1].id,ok:true,result:{parts:[],warnings:[]}}});await last;
 }finally{client.dispose();if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;}
});

test('actual private Polaroid projects: text replacement preserves every protected resource and Bambu setting',{skip:!process.env.AM3D_POLAROID_DIR},async()=>{
 const directory=process.env.AM3D_POLAROID_DIR,names=await fs.readdir(directory);
 const find=kind=>names.find(n=>n.startsWith(`Porta_Polaroid_${kind}_NATAL_FINAL_PRODUCAO_FECHAMENTO_IMAS_CORRIGIDO`)&&n.endsWith('.3mf'));
 const sourceName=find('FELIZ'),treeName=find('ARVORE');assert.ok(sourceName&&treeName,'Both original projects are required');
 const input=new Uint8Array(await fs.readFile(path.join(directory,sourceName))),treeInput=new Uint8Array(await fs.readFile(path.join(directory,treeName)));
 const source=await importer.importPrintProject(input,'3mf'),tree=await importer.importPrintProject(treeInput,'3mf'),region=factory.polaroidTextRegion(source.project),textId=region.replacePartIds[0];
 assert.equal(source.project.parts.length,24);assert.equal(source.project.parts.filter(p=>p.subtype==='modifier').length,20);
 assert.throws(()=>factory.polaroidTextRegion(tree.project),/não possui/);
 assert.equal(source.project.parts.find(p=>p.id===textId).extruder,2);
 assert.ok(source.project.settings.pauses.some(p=>p.z===2.2&&p.command==='M400 U1'));
 const outputDirectory=path.resolve('.local-tests/polaroid-homologacao');await fs.mkdir(outputDirectory,{recursive:true});
 const summary={sourceSha256:source.project.sourceSha256,treeSha256:tree.project.sourceSha256,widthMm:region.maxWidthMm,heightMm:region.maxHeightMm,reliefMm:region.minReliefMm,origin:region.origin,protectedParts:region.protectedPartIds.length,results:[]};
 const bytes=async(zip,name)=>new Uint8Array(await zip.file(name).async('uint8array'));
 for(const text of ['Feliz Natal','Família Silva','Ana e Pedro','Boas Festas','Feliz 2027','Ação e União']){
  const edit={...policy.regionDefaultEdit(region),text},generated=await exporter.exportCustomized3mf(source,[region],[edit]);
  const updated=await importer.importPrintProject(generated,'3mf');assert.equal(updated.project.parts.length,24);
  if(text==='Feliz Natal')assert.deepEqual(generated,input,'Default text restores the exact private original');
  for(const id of region.protectedPartIds){const before=source.project.parts.find(p=>p.id===id),after=updated.project.parts.find(p=>p.id===id);assert.ok(after,id);for(const key of ['positions','indices','transform','extruder','subtype','color','bounds'])assert.deepEqual(after[key],before[key],`${text}: ${id}: ${key}`);}
  const replacement=updated.project.parts.find(p=>p.id===textId);assert.ok(replacement);assert.equal(replacement.extruder,2);assert.equal(replacement.color,'#D92332');assert.deepEqual(replacement.transform,source.project.parts.find(p=>p.id===textId).transform);
  const solid=await custom.toSolid(replacement);assert.equal(solid.status(),'NoError');assert.ok(solid.volume()>0);solid.delete();
  assert.ok(Math.abs(replacement.bounds.min[2]-region.origin[2])<1e-5);assert.ok(replacement.bounds.min[0]>=region.origin[0]-25-1e-5&&replacement.bounds.max[0]<=region.origin[0]+25+1e-5);
  const zip=await JSZip.loadAsync(generated,{checkCRC32:true});
  for(const name of source.project.entries){if(/^(?:3D\/Objects\/object_1\.model|Metadata\/model_settings\.config|_rels\/\.rels|\[Content_Types\]\.xml)$/.test(name)||/^Metadata\/(?:slice_info|plate_|plate_no_light_|top_|pick_)/.test(name))continue;assert.deepEqual(await bytes(zip,name),await bytes(source.zip,name),`${text}: unchanged package entry ${name}`);}
  const beforeConfig=source.documents.get('Metadata/model_settings.config'),afterConfig=updated.documents.get('Metadata/model_settings.config');
  for(const part of pack.descendants(beforeConfig,'part').filter(p=>pack.attribute(p,'id')!=='2')){const candidate=pack.descendants(afterConfig,'part').find(p=>pack.attribute(p,'id')===pack.attribute(part,'id'));assert.equal(candidate?.toString(),part.toString(),`${text}: protected modifier/part settings`);}
  if(text!=='Feliz Natal'){assert.equal(zip.file('Metadata/slice_info.config'),null);assert.equal(zip.file('Metadata/plate_1.png'),null);}
  const safe=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'_'),file=`Porta_Polaroid_${safe}_AM3DBR.3mf`;
  await fs.writeFile(path.join(outputDirectory,file),generated);summary.results.push({text,file,bytes:generated.length,protectedGeometryIdentical:true,protectedSettingsIdentical:true});
 }
 for(const text of ['', 'Uma frase extremamente longa que não cabe em letras imprimíveis'])await assert.rejects(exporter.exportCustomized3mf(source,[region],[{...policy.regionDefaultEdit(region),text}]));
 const stl=await exporter.exportCustomizedStl(source,[region],[{...policy.regionDefaultEdit(region),text:'Família Silva'}],'1');assert.ok(stl.length>84);assert.equal(stl.length,84+new DataView(stl.buffer,stl.byteOffset,stl.byteLength).getUint32(80,true)*50);
 const {parts,...manifest}=source.project;await fs.writeFile(path.join(outputDirectory,'template-version.json'),JSON.stringify({revision:1,sourceSha256:source.project.sourceSha256,sourceFormat:'3mf',manifest:{...manifest,exportFormats:['3mf','zip','stl'],parts:parts.map(({positions,indices,normals,...p})=>p)},regions:[region]},null,2));
 await fs.writeFile(path.join(outputDirectory,'validacao-digital.json'),JSON.stringify(summary,null,2));
 assert.deepEqual(new Uint8Array(await fs.readFile(path.join(directory,sourceName))),input);assert.deepEqual(new Uint8Array(await fs.readFile(path.join(directory,treeName))),treeInput);
 console.log('Private geometry validation and local exports:',outputDirectory);
});
