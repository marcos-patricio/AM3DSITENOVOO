import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';

export async function projectRuntime(){
 const parent=path.resolve('.local-tests');await fs.mkdir(parent,{recursive:true});const directory=await fs.mkdtemp(path.join(parent,'customization-'));
 async function compile(folder){for(const entry of await fs.readdir(folder,{withFileTypes:true})){
  const source=path.join(folder,entry.name);if(entry.isDirectory())await compile(source);
  else if(source.endsWith('.ts')&&!source.endsWith('.worker.ts')&&!source.endsWith('workerClient.ts')){
   const code=ts.transpileModule(await fs.readFile(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
   const target=path.join(directory,path.relative('lib/studio',source).replace(/\.ts$/,'.mjs'));await fs.mkdir(path.dirname(target),{recursive:true});
   await fs.writeFile(target,code.replace(/(from\s+['"]|import\(['"])(\.\.?\/[^'"]+)(['"])/g,(_,a,b,c)=>a+(/\.[a-z]+$/.test(b)?b:b+'.mjs')+c));
  }
 }}
 await compile('lib/studio/project');await compile('lib/studio/cad');
 await fs.writeFile(path.join(directory,'constants.mjs'),ts.transpileModule(await fs.readFile('lib/studio/constants.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText);
 return {load:name=>import(pathToFileURL(path.join(directory,'project',name+'.mjs'))),async close(){if(path.dirname(directory)!==parent||!path.basename(directory).startsWith('customization-'))throw Error('Invalid test directory');await fs.rm(directory,{recursive:true,force:true});}};
}
