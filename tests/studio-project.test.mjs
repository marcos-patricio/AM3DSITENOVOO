import { test,after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import JSZip from 'jszip';

const root=process.cwd();await fs.mkdir(path.join(root,'.local-tests'),{recursive:true});
const temporary=await fs.mkdtemp(path.join(root,'.local-tests/project-'));
after(async()=>{const parent=path.resolve(root,'.local-tests'),target=path.resolve(temporary);if(path.dirname(target)!==parent||!/^project-[\w-]+$/.test(path.basename(target)))throw new Error('Unsafe cleanup target');await fs.rm(target,{recursive:true,force:true});});
async function compile(directory){for(const entry of await fs.readdir(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name);if(entry.isDirectory())await compile(file);
  else if(file.endsWith('.ts')&&!file.endsWith('.worker.ts')&&!file.endsWith('workerClient.ts')){
    const result=ts.transpileModule(await fs.readFile(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    const destination=path.join(temporary,path.relative(path.join(root,'lib/studio'),file).replace(/\.ts$/,'.mjs'));
    await fs.mkdir(path.dirname(destination),{recursive:true});
    await fs.writeFile(destination,result.replace(/(from\s+['"]|import\(['"])(\.\.?\/[^'"]+)(['"])/g,(_,prefix,name,suffix)=>prefix+(/\.[a-z]+$/.test(name)?name:name+'.mjs')+suffix));
  }
}}
await compile(path.join(root,'lib/studio/project'));await compile(path.join(root,'lib/studio/cad'));
await fs.writeFile(path.join(temporary,'constants.mjs'),ts.transpileModule(await fs.readFile(path.join(root,'lib/studio/constants.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText);
const importer=await import(pathToFileURL(path.join(temporary,'project/importer.mjs')));
const exporter=await import(pathToFileURL(path.join(temporary,'project/exporter.mjs')));
const archive=await import(pathToFileURL(path.join(temporary,'project/package.mjs')));
const vectors=await import(pathToFileURL(path.join(temporary,'project/vector.mjs')));
const assistant=await import(pathToFileURL(path.join(temporary,'project/region-assistant.mjs')));
const metadata=await import(pathToFileURL(path.join(temporary,'project/metadata.mjs')));

function cubeXml(id='1'){
 const vertices=[[0,0,0],[10,0,0],[10,10,0],[0,10,0],[0,0,2],[10,0,2],[10,10,2],[0,10,2]];
 const faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
 return `<object id="${id}" type="model"><mesh><vertices>${vertices.map(([x,y,z])=>`<vertex x="${x}" y="${y}" z="${z}"/>`).join('')}</vertices><triangles>${faces.map(([v1,v2,v3])=>`<triangle v1="${v1}" v2="${v2}" v3="${v3}"/>`).join('')}</triangles></mesh></object>`;
}
async function synthetic(){const zip=new JSZip();zip.file('3D/3dmodel.model',`<model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" unit="millimeter"><resources>${cubeXml()}</resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 20 30 0"/><item objectid="1" transform="1 0 0 0 1 0 0 0 1 50 60 0"/></build></model>`);return zip.generateAsync({type:'uint8array'});}

test('3MF imports instances, real transforms and returns original bytes for a no-op',async()=>{
 const bytes=await synthetic(),source=await importer.importPrintProject(bytes,'3mf');
 assert.equal(source.project.parts.length,2);assert.deepEqual(source.project.parts[0].bounds.min,[20,30,0]);assert.deepEqual(source.project.parts[1].bounds.max,[60,70,2]);
 assert.deepEqual(await exporter.exportCustomized3mf(source,[],[]),bytes);
});
test('untrusted XML and paths fail closed; SVG curves, holes and transforms become contours',()=>{
 assert.throws(()=>archive.packagePath('../../escape.xml'),/fora/);
 assert.throws(()=>archive.packagePath('https://evil.test/model'),/externa/);
 assert.throws(()=>archive.parseProjectXml('<!DOCTYPE model [<!ENTITY x "boom">]><model/>'),/entidades/);
 assert.throws(()=>vectors.sanitizeVectorSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),/não suportado/);
 assert.throws(()=>vectors.sanitizeVectorSvg('<svg xmlns="http://www.w3.org/2000/svg"><path onload="alert(1)" d="M0 0h4v4z"/></svg>'),/ativo/);
 const layers=vectors.vectorizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><g transform="translate(5 7) scale(2)"><path fill="#000000" fill-rule="evenodd" d="M0 0h10v10H0z M3 3v4h4V3z"/></g></svg>',20,20);
 assert.ok(layers.length&&layers[0].contours.length>=2);
});

const references=process.env.AM3D_REFERENCE_DIR;
test('private Bambu projects: negatives, pause, printer, protected mesh and real logo replacement',{skip:!references},async()=>{
 const files=(await fs.readdir(references)).filter(name=>/^(01|02).*\.3mf$/.test(name));assert.equal(files.length,2);
 for(const name of files){
  const bytes=new Uint8Array(await fs.readFile(path.join(references,name))),source=await importer.importPrintProject(bytes,'3mf');
  assert.equal(source.project.kind,'bambu');assert.equal(source.project.printer.name,'Bambu Lab A1');assert.equal(source.project.settings.nozzleMm,.4);
  const extracted=metadata.parsePrintMetadata(JSON.stringify(metadata.projectPrintMetadata(source.project)));assert.equal(extracted.printer.name,'Bambu Lab A1');assert.equal(extracted.components.length,source.project.parts.length);
  assert.deepEqual(await exporter.exportCustomized3mf(source,[],[]),bytes);
  if(name.startsWith('01')){assert.ok(source.project.parts.some(p=>p.subtype==='negative_part'));const printable=await exporter.printableParts(source.project.parts);assert.equal(printable.length,1);continue;}
  assert.equal(source.project.parts.length,3);assert.ok(source.project.settings.pauses.some(p=>p.z===2&&p.command==='M400 U1'));
  const base=source.project.parts.find(p=>p.name.startsWith('Tampa')),logos=source.project.parts.filter(p=>p.id!==base.id);
  const origin=[(base.bounds.min[0]+base.bounds.max[0])/2,(base.bounds.min[1]+base.bounds.max[1])/2,base.bounds.max[2]];
  const halfWidth=(Math.max(...logos.map(p=>p.bounds.max[0]))-Math.min(...logos.map(p=>p.bounds.min[0])))/2+.4;
  const halfHeight=(Math.max(...logos.map(p=>p.bounds.max[1]))-Math.min(...logos.map(p=>p.bounds.min[1])))/2+.4;
  const region={id:'logo',name:'Arte da tampa',plateId:'1',targetPartId:base.id,replacePartIds:logos.map(p=>p.id),protectedPartIds:[base.id],origin,normal:[0,0,1],tangent:[1,0,0],polygon:[[-halfWidth,-halfHeight],[halfWidth,-halfHeight],[halfWidth,halfHeight],[-halfWidth,halfHeight]],marginMm:.2,maxWidthMm:halfWidth*2-.4,maxHeightMm:halfHeight*2-.4,minFeatureMm:.4,minReliefMm:.24,maxReliefMm:.24,minRotationDeg:-15,maxRotationDeg:15,modes:['replace'],fonts:['LiberationSans-Bold'],colors:source.project.settings.colors};
  const edit={regionId:'logo',mode:'replace',text:'TESTE',font:'LiberationSans-Bold',widthMm:20,heightMm:4,offsetX:0,offsetY:0,rotationDeg:0,reliefMm:.24,color:'#000000',letterSpacingMm:0};
  const measured=assistant.setReplacedComponents(assistant.regionFromSurface(source.project,{partId:base.id,point:origin,normal:[0,0,1]}),logos.map(p=>p.id),source.project);
  assert.equal(measured.minReliefMm,.24);assert.ok(measured.protectedPartIds.includes(base.id));
  assert.ok((await exporter.exportCustomized3mf(source,[measured],[{...edit,regionId:measured.id}])).length>84,'wizard-measured region exports real reference geometry');
  const customized=await exporter.exportCustomized3mf(source,[region],[edit]);
  assert.notDeepEqual(customized,bytes);
  const updated=await importer.importPrintProject(customized,'3mf');
  const protectedPart=updated.project.parts.find(p=>p.objectId===base.objectId&&p.sourcePath===base.sourcePath);
  assert.deepEqual(protectedPart.positions,base.positions);assert.deepEqual(protectedPart.indices,base.indices);assert.deepEqual(protectedPart.transform,base.transform);
  assert.ok(updated.project.parts.some(p=>p.name.startsWith('Arte ')));
  const zip=await JSZip.loadAsync(customized);
  for(const entry of ['Metadata/custom_gcode_per_layer.xml','Metadata/layer_config_ranges.xml','Metadata/project_settings.config','Metadata/filament_sequence.json'])assert.deepEqual(await zip.file(entry).async('uint8array'),await source.zip.file(entry).async('uint8array'),entry);
  assert.equal(zip.file('Metadata/slice_info.config'),null);assert.equal(zip.file('Metadata/plate_1.png'),null);
  const stl=await exporter.exportCustomizedStl(source,[region],[edit],'1');assert.ok(stl.length>84);
  const {customizeProject}=await import(pathToFileURL(path.join(temporary,'project/customize.mjs')));
  await assert.rejects(()=>customizeProject(source,[region],[{...edit,widthMm:999}]),/limites/);
 }
});
test('prepared surface creates true geometry and preserves a protected base in the exported project',async()=>{
 const zip=new JSZip();zip.file('3D/3dmodel.model',`<model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" unit="millimeter"><resources>${cubeXml()}</resources><build><item objectid="1"/></build></model>`);
 const source=await importer.importPrintProject(await zip.generateAsync({type:'uint8array'}),'3mf'),base=source.project.parts[0];
 const region={id:'top',name:'Top',plateId:'1',targetPartId:base.id,replacePartIds:[],protectedPartIds:[base.id],origin:[5,5,2],normal:[0,0,1],tangent:[1,0,0],polygon:[[-4,-4],[4,-4],[4,4],[-4,4]],marginMm:.4,maxWidthMm:6,maxHeightMm:6,minFeatureMm:.4,minReliefMm:.2,maxReliefMm:.4,minRotationDeg:-90,maxRotationDeg:90,modes:['raised'],fonts:['LiberationSans-Bold'],colors:['#000000']};
 const edit={regionId:'top',mode:'raised',text:'',svgContent:'<svg xmlns="http://www.w3.org/2000/svg"><path fill="#000000" d="M0 0h4v4H0z"/></svg>',font:'LiberationSans-Bold',widthMm:4,heightMm:4,offsetX:0,offsetY:0,rotationDeg:0,reliefMm:.2,color:'#000000',letterSpacingMm:0};
 const result=await importer.importPrintProject(await exporter.exportCustomized3mf(source,[region],[edit]),'3mf');
 assert.equal(result.project.parts.length,2);assert.deepEqual(result.project.parts[0].positions,base.positions);assert.ok(result.project.bounds.max[2]>2);
 const {customizeProject}=await import(pathToFileURL(path.join(temporary,'project/customize.mjs')));
 await assert.rejects(()=>customizeProject(source,[region],[{...edit,offsetX:4}]),/segura/);
 const thin='<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h4v4H0z M5 0h.01v4H5z"/></svg>';
 await assert.rejects(()=>customizeProject(source,[region],[{...edit,svgContent:thin}]),/detalhe isolado/);
 const multicolor='<svg xmlns="http://www.w3.org/2000/svg"><path fill="#ffffff" d="M0 0h4v4H0z"/><path fill="#000000" d="M1 1h2v2H1z"/></svg>';
 const colors=await customizeProject(source,[{...region,colors:['#ffffff','#000000']}],[{...edit,svgContent:multicolor}]);
 const {toSolid}=await import(pathToFileURL(path.join(temporary,'project/customize.mjs'))),generated=colors.parts.filter(part=>part.id.startsWith('generated:'));
 assert.equal(generated.length,2);const white=await toSolid(generated[0]),black=await toSolid(generated[1]);try{const intersection=white.intersect(black);try{assert.ok(intersection.volume()<1e-5,'SVG draw order must not create overlapping filament volumes');}finally{intersection.delete();}}finally{white.delete();black.delete();}
 assert.throws(()=>vectors.sanitizeVectorSvg('<svg xmlns="http://www.w3.org/2000/svg"><path stroke="red" fill="none" d="M0 0h4"/></svg>'),/traços/);
});
