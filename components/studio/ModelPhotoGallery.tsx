'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import * as Dialog from '@radix-ui/react-dialog';
import { Box, ChevronLeft, ChevronRight, Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react';

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const control = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-black/60 p-3 text-white hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';

export default function ModelPhotoGallery({ images, title, children, onSelect }: {
  images: string[]; title: string; children?: React.ReactNode; onSelect?: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; last: Point; distance: number; scale: number; x: number; y: number; pinched: boolean } | null>(null);
  const swipe = useRef<Point | null>(null);
  const swiped = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const index = Math.min(selected, Math.max(0, images.length - 1));
  const update = (scale: number, x = 0, y = 0) => {
    scale = Math.max(1, Math.min(5, scale));
    const rect = viewport.current?.getBoundingClientRect();
    const maxX = (rect?.width || 0) * (scale - 1) / 2;
    const maxY = (rect?.height || 0) * (scale - 1) / 2;
    const next = { scale, x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
    viewRef.current = next;
    setView(next);
  };
  const select = (next: number) => {
    setSelected((next + images.length) % images.length);
    update(1);
    onSelect?.();
  };
  const navigate = (delta: number) => { if (images.length) select(index + delta); };
  const setLightbox = (value: boolean) => {
    if (value) opener.current = document.activeElement as HTMLElement | null;
    setOpen(value); update(1); pointers.current.clear(); gesture.current = null;
  };
  const beginGesture = (pinched: boolean) => {
    const points = [...pointers.current.values()];
    if (!points.length) return;
    const center = points.length > 1 ? midpoint(points[0], points[1]) : points[0];
    gesture.current = { start: center, last: center, distance: points.length > 1 ? distance(points[0], points[1]) : 0, ...viewRef.current, pinched };
  };

  return <Dialog.Root open={open} onOpenChange={setLightbox}>
    {children || <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-current/10 bg-zinc-100 dark:bg-zinc-900" style={{ touchAction: 'pan-y pinch-zoom' }}
      onTouchStart={event => { swiped.current = false; swipe.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null; }}
      onTouchMove={event => { if (event.touches.length > 1) swipe.current = null; }}
      onTouchEnd={event => { const start = swipe.current; swipe.current = null; if (!start || !event.changedTouches.length) return; const dx = event.changedTouches[0].clientX - start.x; const dy = event.changedTouches[0].clientY - start.y; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped.current = true; navigate(dx < 0 ? 1 : -1); } }}>
      {images[index] ? <Dialog.Trigger asChild><button type="button" aria-label={`Ampliar foto ${index + 1} de ${title}`} onClick={event => { if (swiped.current) { event.preventDefault(); swiped.current = false; } }} className="relative block h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <Image src={images[index]} alt={`${title} — foto ${index + 1}`} fill sizes="(min-width: 1024px) 60vw, 100vw" unoptimized={images[index].startsWith('/api/')} className="object-contain" referrerPolicy="no-referrer" />
        <span className="absolute bottom-3 right-3 rounded-full bg-black/60 p-2 text-white"><Maximize2 className="h-4 w-4" /></span>
      </button></Dialog.Trigger> : <div className="flex h-full items-center justify-center text-zinc-500"><Box className="h-16 w-16" aria-label="Modelo sem foto publicada" /></div>}
      {images.length > 1 && <><button type="button" aria-label="Foto anterior" onClick={() => navigate(-1)} className={`absolute left-2 top-1/2 -translate-y-1/2 ${control}`}><ChevronLeft className="h-5 w-5" /></button><button type="button" aria-label="Próxima foto" onClick={() => navigate(1)} className={`absolute right-2 top-1/2 -translate-y-1/2 ${control}`}><ChevronRight className="h-5 w-5" /></button></>}
    </div>}
    {images.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Fotografias do modelo">
      {images.map((url, i) => <button key={url} type="button" onClick={() => { select(i); setLightbox(true); }} aria-label={`Ampliar foto ${i + 1}`} aria-pressed={index === i} className={`relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 bg-zinc-100 ${index === i ? 'border-primary' : 'border-transparent'}`}>
        <Image src={url} alt={`${title} — miniatura ${i + 1}`} fill sizes="96px" unoptimized={url.startsWith('/api/')} className="object-contain" />
      </button>)}
    </div>}
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/95" />
      <Dialog.Content className="fixed inset-0 z-[101] flex h-[100dvh] flex-col text-white focus:outline-none"
        onCloseAutoFocus={event => { event.preventDefault(); opener.current?.focus({ preventScroll: true }); }}
        onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); navigate(event.key === 'ArrowRight' ? 1 : -1); } }}>
        <div className="flex shrink-0 items-center justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <Dialog.Title className="min-w-0 truncate text-sm font-medium">{title}</Dialog.Title>
          <div className="flex shrink-0 items-center gap-1">
            <span className="px-2 text-sm tabular-nums" aria-live="polite">{index + 1}/{images.length}</span>
            <button type="button" aria-label="Diminuir zoom" disabled={view.scale <= 1} className={`${control} disabled:opacity-40`} onClick={() => update(view.scale - 0.5, view.x, view.y)}><Minus className="h-5 w-5" /></button>
            <button type="button" aria-label="Aumentar zoom" disabled={view.scale >= 5} className={`${control} disabled:opacity-40`} onClick={() => update(view.scale + 0.5, view.x, view.y)}><Plus className="h-5 w-5" /></button>
            <button type="button" aria-label="Restaurar imagem inteira" className={`${control} hidden sm:inline-flex`} onClick={() => update(1)}><RotateCcw className="h-5 w-5" /></button>
            <Dialog.Close className={control} aria-label="Fechar galeria"><X className="h-5 w-5" /></Dialog.Close>
          </div>
        </div>
        <div ref={viewport} className="relative min-h-0 flex-1 overflow-hidden" style={{ touchAction: 'none' }}
          onDoubleClick={() => update(view.scale > 1 ? 1 : 2)}
          onPointerDown={event => { if (event.pointerType === 'mouse' && event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); beginGesture(pointers.current.size > 1 || Boolean(gesture.current?.pinched)); }}
          onPointerMove={event => {
            if (!pointers.current.has(event.pointerId) || !gesture.current) return;
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const points = [...pointers.current.values()], g = gesture.current;
            const center = points.length > 1 ? midpoint(points[0], points[1]) : points[0]; g.last = center;
            if (points.length > 1 && g.distance > 0) {
              const scale = Math.max(1, Math.min(5, g.scale * distance(points[0], points[1]) / g.distance));
              const rect = event.currentTarget.getBoundingClientRect();
              const anchor = { x: g.start.x - rect.left - rect.width / 2, y: g.start.y - rect.top - rect.height / 2 };
              update(scale, center.x - g.start.x + anchor.x - (anchor.x - g.x) * scale / g.scale, center.y - g.start.y + anchor.y - (anchor.y - g.y) * scale / g.scale);
            } else if (viewRef.current.scale > 1) update(g.scale, g.x + center.x - g.start.x, g.y + center.y - g.start.y);
          }}
          onPointerUp={event => {
            const g = gesture.current; pointers.current.delete(event.pointerId);
            if (pointers.current.size) { beginGesture(true); return; }
            gesture.current = null;
            if (g && !g.pinched && viewRef.current.scale === 1) { const dx = event.clientX - g.start.x, dy = event.clientY - g.start.y; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) navigate(dx < 0 ? 1 : -1); }
          }}
          onPointerCancel={() => { pointers.current.clear(); gesture.current = null; }}>
          {/* Original storage URL: no Next image resizing in the lightbox. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[index]} alt={`${title} — foto ${index + 1}`} draggable={false} referrerPolicy="no-referrer" className="h-full w-full select-none object-contain" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, cursor: view.scale > 1 ? 'grab' : 'zoom-in' }} />
        </div>
        {images.length > 1 && <><button type="button" aria-label="Foto anterior em tela cheia" className={`absolute left-2 top-1/2 ${control}`} onClick={() => navigate(-1)}><ChevronLeft /></button><button type="button" aria-label="Próxima foto em tela cheia" className={`absolute right-2 top-1/2 ${control}`} onClick={() => navigate(1)}><ChevronRight /></button></>}
        <Dialog.Description className="shrink-0 p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs text-white/65">Arraste para navegar. Use dois dedos para ampliar ou os controles de zoom. No teclado, use ← → e Esc.</Dialog.Description>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
