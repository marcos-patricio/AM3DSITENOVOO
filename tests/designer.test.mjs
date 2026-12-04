import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import {projectRuntime} from './helpers/project-runtime.mjs';
const runtime=await projectRuntime();after(()=>runtime.close());
const policy=await runtime.load('parameters'),custom=await runtime.load('customize'),design=await runtime.load('design'),raster=await runtime.load('raster'),pack=await runtime.load('package');
const {getManifoldKernel,manifoldToPartMesh}=await runtime.load('../cad/manifoldKernel');
const kernel=await getManifoldKernel();
function box(id,size,position,color){const original=kernel.Manifold.cube(size),solid=original.translate(position);original.delete();try{const mesh=manifoldToPartMesh(id,color,solid);return {...mesh,id,sourcePath:'source',objectId:id,buildIndex:0,plateId:'1',transform:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],subtype:'normal_part',extruder:1,bounds:{min:position,max:position.map((v,i)=>v+size[i])}};}finally{solid.delete();}}
const base=box('base',[100,20,1],[-50,-10,0],'#FFFFFF'),decoration=box('old',[20,4,.4],[-10,-2,1],'#D92332');
const region={id:'design',name:'Design',plateId:'1',targetPartId:'base',replacePartIds:['old'],protectedPartIds:['base'],origin:[0,0,1],normal:[0,0,1],tangent:[1,0,0],polygon:[[-42,-6],[42,-6],[42,6],[-42,6]],marginMm:.4,maxWidthMm:83.2,maxHeightMm:11.2,minFeatureMm:.4,minReliefMm:.4,maxReliefMm:.4,minRotationDeg:0,maxRotationDeg:0,modes:['replace'],fonts:['DejaVuSans-Bold'],colors:['#D92332','#218048','#FFFFFF'],allowText:true,allowSvg:true,defaults:{widthMm:83.2,heightMm:11.2},designer:{version:1,maxElements:16,initialScene:{version:1,elements:[{id:'initial',kind:'original',label:'Original',partId:'old',visible:true}]}}};
const source={project:{parts:[base,decoration]},documents:new Map(),sources:new Map()};
const item=(id,shape,color,x=0)=>({id,kind:'shape',label:id,visible:true,x,y:0,widthMm:8,heightMm:8,rotationDeg:0,color,shape});
const edit=elements=>({...policy.regionDefaultEdit(region),design:{version:1,elements}});
const svgItem=content=>{const {shape,...value}=item('logo','rectangle','#218048');return {...value,kind:'svg',svgContent:content};};

test('Designer contract fixes the base and relief, and rejects forged originals, IDs, colors and oversized scenes',()=>{
 custom.validateRegion(region,source.project);policy.validateEditPolicy(region,edit([item('s','star','#218048')]));
 policy.validateEditPolicy(region,{...edit([]),assetId:undefined}); // The shared save flow clears absent private assets this way.
 for(const change of [{reliefMm:.6},{offsetX:1},{font:'forged'},{text:'unexpected'},{targetPartId:'forged'},{svgContent:'<svg/>'}])assert.throws(()=>policy.validateEditPolicy(region,{...edit([]),...change}));
 for(const elements of [[{id:'x',kind:'original',label:'forged',partId:'base',visible:true}],[item('x','star','#000000')],[item('x','star','#218048'),item('x','heart','#218048')],Array.from({length:17},(_,i)=>item('x'+i,'star','#218048')),[{...item('x','star','#218048'),x:NaN}]])assert.throws(()=>policy.validateEditPolicy(region,edit(elements)));
 assert.throws(()=>policy.validateEditPolicy({...region,designer:undefined},edit([])),/não permite/);
});

test('scene makes real manifold solids, keeps the protected base exact and clips overlapping colors',async()=>{
 const result=await custom.customizeProject(source,[region],[edit([item('a','rectangle','#D92332'),item('b','circle','#218048',2)])]);
 assert.equal(result.parts.find(p=>p.id==='base'),base);assert.ok(!result.parts.some(p=>p.id==='old'));
 const parts=result.parts.filter(p=>p.designElementId);assert.equal(parts.length,2);assert.deepEqual(parts.map(p=>p.color),['#D92332','#218048']);
 const solids=[];try{for(const p of parts){const solid=await custom.toSolid(p);assert.equal(solid.status(),'NoError');assert.ok(solid.volume()>0);solids.push(solid);}const intersection=solids[0].intersect(solids[1]);try{assert.ok(intersection.volume()<1e-5);}finally{intersection.delete();}}finally{solids.forEach(s=>s.delete());}
 const retained=await custom.customizeProject(source,[region],[policy.regionDefaultEdit(region)]);assert.equal(retained.parts[0],base);assert.equal(retained.parts[1],decoration);
 assert.deepEqual((await custom.customizeProject(source,[region],[edit([])])).parts,[base]);
 await assert.rejects(custom.customizeProject(source,[region],[edit([{...item('far','star','#218048'),x:42}])]),/região segura/);
 await assert.rejects(custom.customizeProject(source,[region],[edit([{...item('thin','rectangle','#218048'),widthMm:.1,heightMm:.1}])]),/menor|menores/);
});

test('all original vector primitives are manifold and safe SVG/raster imports preserve holes',async()=>{
 for(const shape of ['rectangle','circle','star','heart','tree','smile']){
  const result=await custom.customizeProject(source,[region],[edit([item(shape,shape,'#218048')])]);const solid=await custom.toSolid(result.parts.find(p=>p.designElementId));assert.equal(solid.status(),'NoError',shape);solid.delete();
 }
 const mask=new Uint8Array([1,1,1,1,0,1,1,1,1]),svg=raster.maskToSvg(mask,3,3,'#218048');assert.match(svg,/evenodd/);
 const result=await custom.customizeProject(source,[region],[edit([svgItem(svg)])]);const solid=await custom.toSolid(result.parts.find(p=>p.designElementId));try{assert.ok(Math.abs(solid.volume()-(8*8-8*8/9)*.4)<.001);}finally{solid.delete();}
 assert.throws(()=>raster.maskToSvg(new Uint8Array(9),3,3,'#218048'),/Nenhuma/);assert.throws(()=>raster.rasterDimensions(new Uint8Array([1,2,3])),/PNG ou JPG/);
 const png=new Uint8Array(24);png.set([137,80,78,71,13,10,26,10]);const view=new DataView(png.buffer);view.setUint32(16,100);view.setUint32(20,50);assert.deepEqual(raster.rasterDimensions(png),{width:100,height:50});view.setUint32(16,50000);assert.throws(()=>raster.rasterDimensions(png),/milhões/);
 const bad='<svg xmlns="http://www.w3.org/2000/svg"><image href="https://bad.test/a.png"/></svg>';
 await assert.rejects(custom.customizeProject(source,[region],[edit([svgItem(bad)])]),/não suportado|externas/);
});

test('private universal Polaroid: prepared package, real multi-element exports and protected Bambu resources',{skip:!process.env.AM3D_POLAROID_DIR},async()=>{
 const importer=await runtime.load('importer'),factory=await runtime.load('polaroid'),exporter=await runtime.load('exporter'),prepared=await runtime.load('designer-package');
 const names=await fs.readdir(process.env.AM3D_POLAROID_DIR),name=names.find(n=>n.startsWith('Porta_Polaroid_FELIZ_NATAL_FINAL_PRODUCAO_FECHAMENTO_IMAS_CORRIGIDO')&&n.endsWith('.3mf'));assert.ok(name);
 const input=new Uint8Array(await fs.readFile(path.join(process.env.AM3D_POLAROID_DIR,name))),original=await importer.importPrintProject(input,'3mf'),region=factory.polaroidDesignerRegion(original.project);
 const output=path.resolve('.local-tests/am3d-designer');await fs.mkdir(output,{recursive:true});
 const packaged=await prepared.prepareDesignerPackage(original,[region],'Porta Polaroid universal'),source=await importer.importPrintProject(packaged,'3mf'),descriptor=await prepared.readPreparedDesigner(source);assert.equal(descriptor.regions[0].designer.version,1);
 const packageZip=await JSZip.loadAsync(packaged,{checkCRC32:true});for(const entry of original.project.entries)assert.deepEqual(await packageZip.file(entry).async('uint8array'),await original.zip.file(entry).async('uint8array'),entry);
 await fs.writeFile(path.join(output,'Porta_Polaroid_UNIVERSAL_PACOTE_AM3DBR.3mf'),packaged);
 assert.deepEqual(await exporter.exportCustomized3mf(source,[region],[policy.regionDefaultEdit(region)]),packaged);
 const results=[];
 for(const text of ['Família Silva','Ana e Pedro','Boas Festas','Ação e União']){
  const scene={version:1,elements:[{id:'text',kind:'text',label:'Texto',visible:true,x:0,y:0,widthMm:50,heightMm:7,rotationDeg:0,color:'#D92332',font:region.fonts[0],text},{...item('left','star','#218048',-32),widthMm:4,heightMm:4},{...item('right','heart','#218048',32),widthMm:4,heightMm:4}]};
  const preview=await custom.customizeProject(source,[region],[{...policy.regionDefaultEdit(region),design:scene}]);for(const part of preview.parts.filter(p=>p.designElementId))assert.equal(part.extruder,part.color==='#D92332'?2:3);
  const generated=await exporter.exportCustomized3mf(source,[region],[{...policy.regionDefaultEdit(region),design:scene}]),updated=await importer.importPrintProject(generated,'3mf'),zip=await JSZip.loadAsync(generated,{checkCRC32:true});
  // Removing decorations changes component-list ordinals, not resource IDs or transforms.
  // Match the complete scoped resource + build instance and compare actual arrays.
  for(const id of region.protectedPartIds){const a=source.project.parts.find(p=>p.id===id),matches=updated.project.parts.filter(p=>p.objectId===a.objectId&&p.sourcePath===a.sourcePath&&p.buildIndex===a.buildIndex);assert.equal(matches.length,1,id);const b=matches[0];for(const k of ['positions','indices','transform','color','extruder','subtype'])assert.deepEqual(a[k],b[k],`${id}:${k}`);}
  for(const entry of ['3D/Objects/object_2.model','Metadata/project_settings.config','Metadata/custom_gcode_per_layer.xml'])assert.deepEqual(await zip.file(entry).async('uint8array'),await source.zip.file(entry).async('uint8array'),entry);
  const before=source.documents.get('Metadata/model_settings.config'),after=updated.documents.get('Metadata/model_settings.config');
  for(const part of pack.descendants(before,'part').filter(p=>!['2','3'].includes(pack.attribute(p,'id')))){const candidate=pack.descendants(after,'part').find(p=>pack.attribute(p,'id')===pack.attribute(part,'id'));assert.equal(candidate?.toString(),part.toString(),'protected object/modifier settings');}
  assert.equal(zip.file('Metadata/am3d_designer.json'),null);assert.equal(zip.file('Metadata/slice_info.config'),null);assert.ok(updated.project.settings.pauses.some(p=>p.z===2.2&&p.command==='M400 U1'));assert.equal(updated.project.settings.supports,false);
  for(const part of updated.project.parts.filter(p=>p.subtype==='normal_part')){const solid=await custom.toSolid(part);assert.equal(solid.status(),'NoError');solid.delete();}
  const safe=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'_'),file=`Porta_Polaroid_${safe}_DESIGNER.3mf`;await fs.writeFile(path.join(output,file),generated);results.push({text,file,protectedParts:region.protectedPartIds.length,protectedMeshesAndSettingsIdentical:true});
 }
 for(const text of ['', 'Uma frase extremamente longa que não cabe na faixa permitida'])await assert.rejects(custom.customizeProject(source,[region],[{...policy.regionDefaultEdit(region),design:{version:1,elements:[{id:'text',kind:'text',label:'Texto',visible:true,x:0,y:0,widthMm:50,heightMm:7,rotationDeg:0,color:'#D92332',font:region.fonts[0],text}]}}]));
 const corrupt=await JSZip.loadAsync(packaged);corrupt.file(prepared.DESIGNER_DESCRIPTOR,JSON.stringify({...descriptor,geometrySha256:'a'.repeat(64)}));await assert.rejects(prepared.readPreparedDesigner(await importer.importPrintProject(await corrupt.generateAsync({type:'uint8array'}),'3mf')),/não corresponde/);
 await fs.writeFile(path.join(output,'validacao-digital.json'),JSON.stringify({sourceSha256:original.project.sourceSha256,preparedGeometrySha256:descriptor.geometrySha256,region,results,bambuStudioOpened:false,physicalPrintTested:false},null,2));
 assert.deepEqual(new Uint8Array(await fs.readFile(path.join(process.env.AM3D_POLAROID_DIR,name))),input);
 console.log('Private Designer package and exports:',output);
});
