/** Bounded, local silhouette conversion. No remote service or image embedding in 3MF. */
export function rasterDimensions(bytes:Uint8Array):{width:number;height:number}{
  let width=0,height=0;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)){width=view.getUint32(16);height=view.getUint32(20);}
  else if(bytes[0]===255&&bytes[1]===216){
    let i=2;
    while(i+4<=bytes.length){
      if(bytes[i++]!==255)throw Error('JPEG inválido.');let marker=bytes[i++];while(marker===255)marker=bytes[i++];
      if(marker===0xd9||marker===0xda)break;
      if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(i+2>bytes.length)break;const length=view.getUint16(i);if(length<2||i+length>bytes.length)throw Error('JPEG incompleto.');
      if([0xc0,0xc1,0xc2].includes(marker)){if(length<8)throw Error('JPEG inválido.');height=view.getUint16(i+3);width=view.getUint16(i+5);break;}
      i+=length;
    }
  }
  if(!width||!height||width>4096||height>4096||width*height>4000000)throw Error('Use PNG ou JPG de até 4 milhões de pixels e 4096 px por lado.');
  return {width,height};
}

export function maskToSvg(mask:Uint8Array,width:number,height:number,color:string):string{
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>256||height>256||mask.length!==width*height||!/^#[\da-f]{6}$/i.test(color))throw Error('Imagem ou cor inválida.');
  const edges=new Map<string,Array<[number,number]>>();let count=0;
  const add=(x:number,y:number,a:number,b:number)=>{const key=`${x},${y}`;const list=edges.get(key)||[];list.push([a,b]);edges.set(key,list);if(++count>20000)throw Error('A imagem tem detalhes demais. Simplifique o logo.');};
  const on=(x:number,y:number)=>x>=0&&y>=0&&x<width&&y<height&&mask[y*width+x]!==0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(on(x,y)){
    if(!on(x,y-1))add(x,y,x+1,y);if(!on(x+1,y))add(x+1,y,x+1,y+1);
    if(!on(x,y+1))add(x+1,y+1,x,y+1);if(!on(x-1,y))add(x,y+1,x,y);
  }
  const paths:string[]=[];
  while(edges.size){
    const start=edges.keys().next().value!;let current=start,steps=0;const loop:Array<[number,number]>=[];
    do{const point=current.split(',').map(Number) as [number,number];loop.push(point);const options=edges.get(current);if(!options?.length)throw Error('Contorno incompleto na imagem.');const next=options.pop()!;if(!options.length)edges.delete(current);current=next.join(',');if(++steps>20000)throw Error('Contorno complexo demais.');}while(current!==start);
    const simplified=loop.filter((p,i)=>{const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length];return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);});
    if(simplified.length>=3)paths.push(simplified.map((p,i)=>`${i?'L':'M'}${p.join(' ')}`).join('')+'Z');
    if(paths.length>512)throw Error('A imagem tem partes isoladas demais. Use um logo limpo.');
  }
  if(!paths.length)throw Error('Nenhuma silhueta encontrada. Use uma imagem com desenho escuro e fundo claro/transparente.');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><path fill="${color}" fill-rule="evenodd" d="${paths.join('')}"/></svg>`;
  if(svg.length>64*1024)throw Error('O resultado excedeu o limite de vetores. Simplifique a imagem.');return svg;
}

export async function rasterFileToSvg(file:File,color:string,threshold=160):Promise<string>{
  if(file.size>4*1024*1024)throw Error('A imagem deve ter até 4 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());rasterDimensions(bytes);
  const bitmap=await createImageBitmap(file);
  try{
    if(bitmap.width>4096||bitmap.height>4096||bitmap.width*bitmap.height>4000000)throw Error('A imagem decodificada excede o limite de pixels.');
    const scale=Math.min(1,128/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)throw Error('Conversão de imagem indisponível neste navegador.');context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const pixels=context.getImageData(0,0,canvas.width,canvas.height).data,mask=new Uint8Array(canvas.width*canvas.height);
    for(let i=0;i<mask.length;i++)mask[i]=pixels[i*4+3]>127&&.2126*pixels[i*4]+.7152*pixels[i*4+1]+.0722*pixels[i*4+2]<threshold?1:0;
    return maskToSvg(mask,canvas.width,canvas.height,color);
  }finally{bitmap.close();}
}
