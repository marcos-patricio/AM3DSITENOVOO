'use client';
import {useEffect,useState} from 'react';
import {Bookmark} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {toast} from 'sonner';
export default function SaveModelButton({modelId}:{modelId:string}){
 const[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;fetch('/api/studio/saved').then(r=>r.ok?r.json():null).then(data=>{if(active&&data)setSaved(data.items.some((item:{model_id:string})=>item.model_id===modelId));}).catch(()=>{});return()=>{active=false;};},[modelId]);
 return <Button variant="outline" selected={saved} loading={busy} onClick={async()=>{setBusy(true);try{const response=await fetch('/api/studio/saved',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modelId,remove:saved})}),data=await response.json();if(response.status===401){window.location.assign(`/conta?next=${encodeURIComponent(window.location.pathname)}`);return;}if(!response.ok)throw new Error(data.error);setSaved(data.saved);toast.success(data.saved?'Modelo guardado na biblioteca.':'Modelo removido da biblioteca.');}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}}><Bookmark className={saved?'fill-current':''}/>{saved?'Salvo na biblioteca':'Salvar na biblioteca'}</Button>;
}
