'use client';
import type {CadGenerationResult} from './types';
export function generateCadInWorker(generatorSlug:string,params:Record<string,unknown>,signal?:AbortSignal):Promise<CadGenerationResult>{
 return new Promise((resolve,reject)=>{
  if(typeof Worker==='undefined'){reject(new Error('Este navegador não suporta o editor. Abra no navegador externo.'));return;}
  if(signal?.aborted){reject(new Error('Processamento cancelado.'));return;}
  let worker:Worker;try{worker=new Worker(new URL('./cad.worker.ts',import.meta.url),{type:'module'});}catch{reject(new Error('Não foi possível iniciar o editor neste navegador.'));return;}
  let finished=false;
  const cleanup=()=>{worker.terminate();clearTimeout(timer);signal?.removeEventListener('abort',cancel);};
  const fail=(message:string)=>{if(finished)return;finished=true;cleanup();reject(new Error(message));};
  const cancel=()=>fail('Processamento cancelado.');
  const timer=setTimeout(()=>fail('O cálculo excedeu o limite deste dispositivo. Reduza a complexidade ou use outro dispositivo.'),45000);
  signal?.addEventListener('abort',cancel,{once:true});
  worker.onerror=()=>fail('Não foi possível calcular a geometria. Tente no navegador externo.');
  worker.onmessage=event=>{if(finished)return;const{ok,result,error}=event.data;if(!ok||!result){fail(error||'Falha na geometria.');return;}finished=true;cleanup();resolve(result);};
  worker.postMessage({id:1,generatorSlug,params});
 });
}
