import JSZip from 'jszip';
import { DOMParser, XMLSerializer, type Document, type Element } from '@xmldom/xmldom';

export const PROJECT_LIMITS = { file: 50*1024*1024, total: 96*1024*1024, entry: 32*1024*1024, entries: 2048, triangles: 500000, vertices: 250000, depth: 32 };
export function packagePath(target: string, relativeTo = ''): string {
  if (!target || /[\\\u0000-\u001f]/.test(target) || /^[a-z][a-z\d+.-]*:/i.test(target) || target.startsWith('//')) throw new Error('Referência externa ou caminho inseguro no projeto.');
  const pieces = target.startsWith('/') ? [] : relativeTo.split('/').slice(0,-1);
  for (const raw of target.replace(/^\//,'').split('/')) {
    const part = decodeURIComponent(raw);
    if (/[\\/\u0000-\u001f]/.test(part)) throw new Error('Caminho codificado inseguro.');
    if (part === '..') { if (!pieces.length) throw new Error('Referência fora do pacote.'); pieces.pop(); }
    else if (part && part !== '.') pieces.push(part);
  }
  return pieces.join('/');
}

export function inspectZipDirectory(bytes: Uint8Array) {
  if (bytes.length > PROJECT_LIMITS.file || bytes.length < 22) throw new Error('Arquivo fora do limite de 50 MB ou ZIP incompleto.');
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end = -1;
  for (let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--) if(view.getUint32(i,true)===0x06054b50 && i+22+view.getUint16(i+20,true)===bytes.length){end=i;break;}
  if(end<0 || view.getUint16(end+4,true)!==0 || view.getUint16(end+6,true)!==0) throw new Error('ZIP inválido ou multipartes não suportado.');
  const count=view.getUint16(end+10,true), offset=view.getUint32(end+16,true);
  if(count>PROJECT_LIMITS.entries || count===65535 || offset>=end) throw new Error('ZIP complexo demais ou ZIP64 não suportado.');
  let cursor=offset,total=0; const names=new Set<string>();
  for(let i=0;i<count;i++){
    if(cursor+46>end || view.getUint32(cursor,true)!==0x02014b50) throw new Error('Diretório ZIP inválido.');
    const flags=view.getUint16(cursor+8,true), method=view.getUint16(cursor+10,true), compressed=view.getUint32(cursor+20,true), size=view.getUint32(cursor+24,true);
    const nameLength=view.getUint16(cursor+28,true), extra=view.getUint16(cursor+30,true), comment=view.getUint16(cursor+32,true);
    if(cursor+46+nameLength+extra+comment>end || (flags&1) || ![0,8].includes(method) || size>PROJECT_LIMITS.entry || (size>1024*1024 && size/Math.max(1,compressed)>200)) throw new Error('ZIP criptografado, excessivo ou potencialmente malicioso.');
    const name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(cursor+46,cursor+46+nameLength));
    const safe=packagePath(name); if(safe!==name.replace(/\/$/, '') || names.has(safe)) throw new Error('Caminho inseguro ou duplicado no ZIP.');
    names.add(safe); total+=size; if(total>PROJECT_LIMITS.total) throw new Error('Projeto excede o limite descompactado de 96 MB.');
    cursor+=46+nameLength+extra+comment;
  }
  return { total, count };
}

export async function openProjectPackage(bytes: Uint8Array) {
  inspectZipDirectory(bytes);
  const zip=await JSZip.loadAsync(bytes, { createFolders: false });
  // Check actual expansion, including opaque entries later preserved by export.
  // Central-directory sizes alone are attacker-controlled.
  let expanded=0;
  for(const [path,file] of Object.entries(zip.files))if(!file.dir){const content=await readPackageEntry(zip,path);expanded+=content.length;if(expanded>PROJECT_LIMITS.total)throw new Error('Projeto excede o limite real descompactado de 96 MB.');}
  return zip;
}
export function readPackageEntry(zip: JSZip, path: string, limit=PROJECT_LIMITS.entry): Promise<Uint8Array> {
  const file=zip.file(path); if(!file) throw new Error(`Entrada ausente no projeto: ${path}`);
  return new Promise((resolve,reject)=>{
    const chunks: Uint8Array[]=[]; let length=0, stopped=false;
    const stream=(file as typeof file & { internalStream(type:'uint8array'):JSZip.JSZipStreamHelper<Uint8Array> }).internalStream('uint8array');
    stream.on('data',(chunk:Uint8Array)=>{ if(stopped)return; length+=chunk.length; if(length>limit){stopped=true;stream.pause();reject(new Error('Descompactação excedeu o limite permitido.'));return;} chunks.push(chunk); });
    stream.on('error',reject).on('end',()=>{if(stopped)return;const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}resolve(bytes);}).resume();
  });
}
export function parseProjectXml(text: string): Document {
  if(text.length>PROJECT_LIMITS.entry || /<!\s*(DOCTYPE|ENTITY)/i.test(text)) throw new Error('XML com entidades, DTD ou tamanho não permitido.');
  return new DOMParser({ onError: (_level,message)=>{throw new Error(`XML inválido: ${message.slice(0,120)}`);} }).parseFromString(text,'application/xml');
}
export async function readXml(zip: JSZip,path: string) { return parseProjectXml(new TextDecoder('utf-8',{fatal:true}).decode(await readPackageEntry(zip,path))); }
export function children(node: Element, name: string): Element[] { return Array.from(node.childNodes).filter((n):n is Element=>n.nodeType===1 && (n as Element).localName===name); }
export function descendants(node: Document|Element,name:string):Element[]{ return Array.from(node.getElementsByTagName('*')).filter(n=>name==='*'||n.localName===name); }
export const attribute=(node:Element,name:string)=>{
  const direct=node.getAttribute(name);if(direct!==null)return direct;
  if(name.startsWith('p:'))return Array.from(node.attributes).find(attr=>attr.localName===name.slice(2)&&attr.namespaceURI==='http://schemas.microsoft.com/3dmanufacturing/production/2015/06')?.value||'';
  return '';
};
export const xmlBytes=(document:Document)=>new TextEncoder().encode(new XMLSerializer().serializeToString(document));
export async function sha256(bytes: Uint8Array) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(b=>b.toString(16).padStart(2,'0')).join(''); }
