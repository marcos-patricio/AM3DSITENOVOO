'use client';

import type { CadGenerationResult } from './types';
import { runGenerator } from './generators/registry';

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextId = 1;

const pending = new Map<
  number,
  { resolve: (res: CadGenerationResult) => void; reject: (err: Error) => void }
>();

function getCadWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./cad.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (event) => {
        const { id, ok, result, error } = event.data as {
          id: number;
          ok: boolean;
          result?: CadGenerationResult;
          error?: string;
        };
        const handler = pending.get(id);
        if (!handler) return;
        pending.delete(id);
        if (ok && result) {
          handler.resolve(result);
        } else {
          handler.reject(new Error(error || 'Falha no cálculo CAD.'));
        }
      };
      workerInstance.onerror = () => {
        workerFailed = true;
        workerInstance?.terminate();
        workerInstance = null;
        for (const [id, handler] of pending.entries()) {
          pending.delete(id);
          handler.reject(new Error('Worker fallback'));
        }
      };
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return workerInstance;
}

export async function generateCadInWorker(
  generatorSlug: string,
  params: Record<string, unknown>
): Promise<CadGenerationResult> {
  const worker = getCadWorker();
  if (!worker) {
    return runGenerator(generatorSlug, params);
  }

  try {
    return await new Promise<CadGenerationResult>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, generatorSlug, params });
    });
  } catch {
    return runGenerator(generatorSlug, params);
  }
}
