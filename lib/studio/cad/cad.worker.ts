import { runGenerator } from './generators/registry';

interface WorkerRequest {
  id: number;
  generatorSlug: string;
  params: Record<string, unknown>;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  if(typeof document!=='undefined'||(event.origin!==''&&event.origin!==self.location.origin))return;
  const { id, generatorSlug, params } = event.data;
  try {
    const result = await runGenerator(generatorSlug, params);
    const transferables: ArrayBuffer[] = [];
    for (const part of result.parts) {
      if (part.positions.buffer instanceof ArrayBuffer) transferables.push(part.positions.buffer);
      if (part.normals.buffer instanceof ArrayBuffer) transferables.push(part.normals.buffer);
      if (part.indices.buffer instanceof ArrayBuffer) transferables.push(part.indices.buffer);
    }
    (self as unknown as Worker).postMessage({ id, ok: true, result }, transferables);
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao gerar geometria 3D.',
    });
  }
};
