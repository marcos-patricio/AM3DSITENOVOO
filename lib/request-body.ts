export class PayloadTooLargeError extends Error {
  constructor() { super('Solicitação maior que o limite permitido.'); }
}

async function readBytes(request: Request, maxBytes: number): Promise<Buffer<ArrayBuffer>> {
  if (Number(request.headers.get('content-length') || 0) > maxBytes) throw new PayloadTooLargeError();
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await reader.cancel(); throw new PayloadTooLargeError(); }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readBoundedJson(request: Request, maxBytes = 64 * 1024) {
  return JSON.parse((await readBytes(request, maxBytes)).toString('utf8'));
}

export async function readBoundedForm(request: Request, maxBytes: number) {
  return new Response(await readBytes(request, maxBytes), { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData();
}
