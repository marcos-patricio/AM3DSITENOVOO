'use client';

import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import type { Model3DViewerProps } from './Model3DViewer';

const DynamicModel3DViewer = dynamic<Model3DViewerProps>(
  () => import('./Model3DViewer'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] w-full flex-col items-center justify-center rounded-2xl border border-gray-200/70 bg-gray-900/5 text-gray-400 md:h-[480px]">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="mt-2 text-xs font-medium">Inicializando visualizador 3D...</p>
      </div>
    ),
  }
);

export default DynamicModel3DViewer;
