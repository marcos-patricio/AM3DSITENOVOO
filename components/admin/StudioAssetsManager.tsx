'use client';

import Image from 'next/image';
import { useEffect,useRef,useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { DigitalModel,DigitalModelFile } from '@/lib/types';
import { prepareStudioImage } from '@/lib/studio/image-upload';
import {ProjectWorkerClient} from '@/lib/studio/project/client';
import {projectPrintMetadata,parsePrintMetadata} from '@/lib/studio/project/metadata';
import StudioPrintMetadata from './StudioPrintMetadata';

export interface StudioImage {
  id: string;
  model_id: string;
  file_name: string;
  file_size_bytes: number | null;
  position: number;
}

interface UploadState {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: 'aguardando' | 'analisando' | 'enviando' | 'concluído' | 'erro';
  error?: string;
  warning?: string;
}

export const formatStudioBytes = (size: number) => {
  const divisor = size < 1024 ? 1 : size < 1024 * 1024 ? 1024 : 1024 * 1024;
  const unit = divisor === 1 ? 'B' : divisor === 1024 ? 'KB' : 'MB';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(size / divisor)} ${unit}`;
};

export default function StudioAssetsManager({ modelId, coverUrl, images, files, onRefresh, onCoverChanged, onBusyChange,onPrintMetadata }: {
  modelId: string;
  coverUrl?: string;
  images: StudioImage[];
  files: DigitalModelFile[];
  onRefresh: () => Promise<void>;
  onCoverChanged: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
  onPrintMetadata?: (patch:Partial<DigitalModel>)=>void;
}) {
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [fileNames, setFileNames] = useState<Record<string, string>>({});
  const [fileVersions,setFileVersions]=useState<Record<string,string>>({});
  const [thumbnails,setThumbnails]=useState<Array<{id:string;name:string;url:string;file:File}>>([]);
  const imageUrls=useRef<string[]>([]),analysis=useRef<ProjectWorkerClient|null>(null);
  useEffect(()=>()=>{analysis.current?.dispose();imageUrls.current.forEach(url=>URL.revokeObjectURL(url));},[]);
  const sortedImages = [...images].sort((a, b) => a.position - b.position);

  const setWorking = (working: boolean) => {
    setBusy(working);
    onBusyChange(working);
  };

  const mutateAsset = async (method: 'PATCH' | 'DELETE', id: string, kind: 'image' | 'file', payload: Record<string, unknown> = {}) => {
    const res = await fetch(`/api/admin/studio/files${method === 'DELETE' ? `?id=${encodeURIComponent(id)}&kind=${kind}` : ''}`, {
      method,
      ...(method === 'PATCH' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, kind, ...payload }) } : {}),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Não foi possível atualizar o arquivo.');
    return json;
  };

  const runMutation = async (operation: () => Promise<void>) => {
    setWorking(true);
    try {
      await operation();
      await onRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro de conexão. Tente novamente.');
    } finally {
      setWorking(false);
    }
  };

  const uploadFiles = async (selected: FileList | null, kind: 'cover_image' | 'digital_file', replaceId?: string) => {
    if (!selected?.length || busy) return;
    const queue = Array.from(selected);
    const entries: UploadState[] = queue.map((file) => ({ id: crypto.randomUUID(), name: file.name, size: file.size, progress: 0, status: 'aguardando' }));
    setUploads(entries);
    setWorking(true);
    try {
      for (const [index, file] of queue.entries()) {
        const entry = entries[index];
        const update = (patch: Partial<UploadState>) => setUploads((current) => current.map((item) => item.id === entry.id ? { ...item, ...patch } : item));
        const extension = file.name.split('.').pop()?.toLowerCase() || '';
        const image = kind === 'cover_image';
        if (!(image ? ['png', 'jpg', 'jpeg', 'webp'] : ['stl', '3mf', 'zip']).includes(extension) || !file.size || file.size > (image ? 8 : 50) * 1024 * 1024) {
          update({ status: 'erro', error: `Use ${image ? 'JPG, PNG ou WEBP, até 8 MB' : 'STL, 3MF ou ZIP, até 50 MB'} por arquivo.` });
          continue;
        }
        let prepared = file;
        if (image) {
          try { prepared = await prepareStudioImage(file); update({ size: prepared.size, name: prepared.name }); }
          catch (error) { update({ status: 'erro', error: error instanceof Error ? error.message : 'Imagem inválida.' }); continue; }
        }
        const body = new FormData();
        let thumbnail:Uint8Array|undefined;
        if(!image&&(extension==='3mf'||extension==='stl')){
          update({status:'analisando'});const worker=new ProjectWorkerClient();analysis.current=worker;
          try{const result=await worker.load(new Uint8Array(await file.arrayBuffer()),extension);const metadata=JSON.stringify(projectPrintMetadata(result.project));parsePrintMetadata(metadata);body.append('printMetadata',metadata);thumbnail=result.thumbnail;}
          catch(error){update({warning:`Original será enviado. Informações não extraídas: ${error instanceof Error?error.message:'prévia indisponível'}`});}
          finally{worker.dispose();analysis.current=null;}
        }
        body.append('kind', kind);
        body.append('modelId', modelId);
        body.append('file', prepared);
        if (replaceId) body.append('replaceId', replaceId);
        update({ status: 'enviando' });
        try {
          const result = await new Promise<{ url?: string }>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', '/api/admin/studio/files');
            xhr.responseType = 'json';
            xhr.timeout = 300_000;
            xhr.upload.onprogress = (event) => {
              if (event.lengthComputable) update({ progress: Math.min(99, Math.round(event.loaded / event.total * 100)) });
            };
            xhr.onload = () => xhr.status >= 200 && xhr.status < 300
              ? resolve(xhr.response || {})
              : reject(new Error(xhr.response?.error || 'Falha no upload. Tente novamente.'));
            xhr.onerror = () => reject(new Error('Conexão interrompida durante o envio.'));
            xhr.ontimeout = () => reject(new Error('Tempo de envio excedido. Tente novamente.'));
            xhr.send(body);
          });
          update({ progress: 100, status: 'concluído' });
          if(thumbnail){const photo=new File([new Uint8Array(thumbnail)],`${file.name.replace(/\.[^.]+$/,'')}-miniatura.png`,{type:'image/png'}),url=URL.createObjectURL(photo);imageUrls.current.push(url);setThumbnails(old=>[...old,{id:entry.id,name:file.name,url,file:photo}]);}
          if (image && result.url && !coverUrl && index === 0) onCoverChanged(result.url);
        } catch (error) {
          update({ status: 'erro', error: error instanceof Error ? error.message : 'Erro ao enviar arquivo.' });
        }
      }
      await onRefresh();
    } finally {
      setWorking(false);
    }
  };

  const moveImage = async (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= sortedImages.length) return;
    await runMutation(async () => {
      const orderedIds = sortedImages.map((image) => image.id);
      [orderedIds[index], orderedIds[next]] = [orderedIds[next], orderedIds[index]];
      await mutateAsset('PATCH', sortedImages[index].id, 'image', { modelId, orderedIds });
    });
  };

  return (
    <div className="space-y-5 rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Fotos e arquivos</h3>
          <p className="mt-1 text-xs text-gray-500">Envie várias fotos e arquivos. O ZIP completo deve ser anexado por você.</p>
        </div>
        {busy && <span className="flex items-center gap-2 text-xs font-semibold text-primary"><Loader2 className="h-4 w-4 animate-spin" /> Processando</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold ${busy ? 'pointer-events-none opacity-50' : 'hover:bg-gray-100'}`}>
          <ImagePlus className="h-4 w-4 text-primary" /> Adicionar fotos
          <input type="file" multiple accept=".jpg,.jpeg,.png,.webp" disabled={busy} className="sr-only" onChange={(event) => { void uploadFiles(event.target.files, 'cover_image'); event.target.value = ''; }} />
        </label>
        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold ${busy ? 'pointer-events-none opacity-50' : 'hover:bg-gray-100'}`}>
          <Upload className="h-4 w-4 text-primary" /> Adicionar STL / 3MF / ZIP
          <input type="file" multiple accept=".stl,.3mf,.zip" disabled={busy} className="sr-only" onChange={(event) => { void uploadFiles(event.target.files, 'digital_file'); event.target.value = ''; }} />
        </label>
      </div>
      {uploads.length > 0 && <div aria-live="polite" className="space-y-2">
        {uploads.map((upload) => <div key={upload.id} className="rounded-xl border border-gray-200 bg-white p-3 text-xs">
          <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-semibold">{upload.name}</span><span className="shrink-0 text-gray-500">{formatStudioBytes(upload.size)} · {upload.status}</span></div>
          <progress aria-label={`Envio de ${upload.name}`} value={upload.progress} max={100} className="mt-2 h-1.5 w-full accent-primary" />
          {upload.error && <p className="mt-1 text-red-600">{upload.error}</p>}
          {upload.warning && <p className="mt-1 text-amber-700">{upload.warning}</p>}
        </div>)}
      </div>}
      {analysis.current&&<button type="button" className="text-xs font-semibold text-primary" onClick={()=>analysis.current?.dispose()}>Pular análise e enviar somente o original</button>}
      {thumbnails.length>0&&<div className="grid gap-3 sm:grid-cols-2">{thumbnails.map(item=><div key={item.id} className="rounded-xl border bg-white p-3"><Image src={item.url} alt={`Miniatura original de ${item.name}`} unoptimized width={240} height={160} className="h-32 w-full object-contain"/><button type="button" disabled={busy} className="mt-2 min-h-11 text-xs font-semibold text-primary" onClick={()=>void runMutation(async()=>{const form=new FormData();form.set('modelId',modelId);form.set('kind','cover_image');form.set('file',await prepareStudioImage(item.file));const response=await fetch('/api/admin/studio/files',{method:'POST',body:form}),data=await response.json();if(!response.ok)throw new Error(data.error);if(!coverUrl)onCoverChanged(data.url);setThumbnails(old=>old.filter(thumb=>thumb.id!==item.id));URL.revokeObjectURL(item.url);})}>Adicionar miniatura à galeria</button></div>)}</div>}
      {sortedImages.length > 0 ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {sortedImages.map((image, index) => {
          const url = `/api/studio/images/${image.id}`;
          const isCover = coverUrl === url;
          return <div key={image.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <Image src={url} alt={image.file_name} width={240} height={180} unoptimized className="aspect-[4/3] w-full object-cover" />
            <div className="space-y-2 p-2">
              <p className="truncate text-[11px] text-gray-500" title={image.file_name}>{image.file_name}</p>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" disabled={busy} className={`rounded-lg px-2 py-1 text-[11px] font-bold ${isCover ? 'bg-primary text-white' : 'bg-gray-100 text-gray-700'}`} onClick={() => void runMutation(async () => { await mutateAsset('PATCH', image.id, 'image', { isCover: true }); onCoverChanged(url); })}><Star className="mr-1 inline h-3 w-3" />{isCover ? 'Capa' : 'Usar capa'}</button>
                <button type="button" title="Mover antes" aria-label="Mover imagem antes" disabled={busy || index === 0} className="rounded-lg p-1 text-gray-600 disabled:opacity-30" onClick={() => void moveImage(index, -1)}><ArrowUp className="h-4 w-4" /></button>
                <button type="button" title="Mover depois" aria-label="Mover imagem depois" disabled={busy || index === sortedImages.length - 1} className="rounded-lg p-1 text-gray-600 disabled:opacity-30" onClick={() => void moveImage(index, 1)}><ArrowDown className="h-4 w-4" /></button>
                <button type="button" title="Remover imagem" aria-label="Remover imagem" disabled={busy} className="rounded-lg p-1 text-red-500" onClick={() => { if (window.confirm(`Remover a foto ${image.file_name}?`)) void runMutation(async () => { await mutateAsset('DELETE', image.id, 'image'); if (isCover) onCoverChanged(''); }); }}><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          </div>;
        })}
      </div> : <p className="text-xs text-gray-500">Nenhuma foto anexada.</p>}
      <div className="space-y-2">
        {files.map((file) => <div key={file.id} className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <input aria-label={`Nome do arquivo ${file.file_name}`} value={fileNames[file.id] ?? file.file_name} onChange={(event) => setFileNames((current) => ({ ...current, [file.id]: event.target.value }))} className="w-full rounded-lg border border-gray-200 px-2 py-1 text-xs font-semibold" maxLength={180} />
            <p className="mt-1 text-[11px] text-gray-500">{file.format.toUpperCase()} · {formatStudioBytes(file.file_size_bytes)} · {file.version_label}</p>
            <label className="mt-2 block text-xs text-gray-500">Versão<input maxLength={24} value={fileVersions[file.id]??file.version_label} onChange={e=>setFileVersions(old=>({...old,[file.id]:e.target.value}))} className="ml-2 rounded-lg border px-2 py-1 text-gray-800"/></label>
            {file.print_metadata&&<StudioPrintMetadata metadata={file.print_metadata} onApply={onPrintMetadata}/>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || ((!fileNames[file.id] || fileNames[file.id] === file.file_name) && (!fileVersions[file.id] || fileVersions[file.id] === file.version_label))} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40" onClick={() => void runMutation(async () => { await mutateAsset('PATCH', file.id, 'file', { name: fileNames[file.id]||file.file_name,versionLabel:fileVersions[file.id]||file.version_label }); toast.success('Nome do arquivo atualizado.'); })}>Salvar arquivo</button>
            <label className={`cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold ${busy ? 'pointer-events-none opacity-40' : ''}`}>Substituir<input type="file" accept={`.${file.format}`} disabled={busy} className="sr-only" onChange={(event) => { void uploadFiles(event.target.files, 'digital_file', file.id); event.target.value = ''; }} /></label>
            <button type="button" disabled={busy} className="rounded-lg p-1.5 text-red-500 hover:bg-red-50" aria-label={`Remover ${file.file_name}`} onClick={() => { if (window.confirm(`Remover o arquivo ${file.file_name}?`)) void runMutation(async () => { await mutateAsset('DELETE', file.id, 'file'); }); }}><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>)}
        {files.length === 0 && <p className="text-xs text-gray-500">Nenhum arquivo anexado. Adicione os arquivos antes de publicar.</p>}
      </div>
    </div>
  );
}
