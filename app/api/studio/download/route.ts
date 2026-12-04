import { readBoundedJson } from '@/lib/request-body';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { checkUserEntitlement, isUuid } from '@/lib/studio/server';
import { allowedStudioOrigin, downloadVisitorHash } from '@/lib/studio/download-security';
import type { DigitalModelFile } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!allowedStudioOrigin(req)) return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 });
  const visitorHash = downloadVisitorHash(req.headers);
  const db = createSupabaseAdminClient();
  if (!visitorHash || !db) return NextResponse.json({ error: 'Download temporariamente indisponível. Tente novamente mais tarde.' }, { status: 503 });
  try {
    if (Number(req.headers.get('content-length') || 0) > 4096) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: 413 });
    const body = await readBoundedJson(req, 4096);
    const modelId = typeof body.modelId === 'string' ? body.modelId : '';
    const fileId = typeof body.fileId === 'string' ? body.fileId : '';
    if (!isUuid(modelId) || (fileId && !isUuid(fileId))) return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 });
    const { data: model, error } = await db.from('digital_models').select('*').eq('id', modelId).eq('active', true).eq('archived_demo', false).maybeSingle();
    if (error) return NextResponse.json({ error: 'Catálogo indisponível.' }, { status: 503 });
    if (!model) return NextResponse.json({ error: 'Modelo não encontrado.' }, { status: 404 });
    if(model.original_download_allowed===false)return NextResponse.json({error:'O original deste modelo não está disponível para download. Use a personalização publicada.'},{status:403});
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!await checkUserEntitlement(model, user?.id, user?.email)) return NextResponse.json({ error: 'Solicite a liberação deste modelo premium.' }, { status: 403 });
    let query = db.from('digital_model_files').select('*').eq('model_id', modelId);
    if (body.mode === 'bundle') query = query.eq('format', 'zip');
    else if (fileId) query = query.eq('id', fileId);
    const { data: files, error: filesError } = await query.order('is_primary', { ascending: false }).order('created_at').limit(1);
    if (filesError) return NextResponse.json({ error: 'Arquivos indisponíveis.' }, { status: 503 });
    const target = files?.[0] as DigitalModelFile | undefined;
    if (!target?.storage_path) return NextResponse.json({ error: body.mode === 'bundle' ? 'Este modelo não possui pacote ZIP cadastrado.' : 'Arquivo não encontrado.' }, { status: 404 });
    const bucket = target.storage_bucket || 'digital-files';
    if (!['digital-files', 'model3d-files'].includes(bucket)) return NextResponse.json({ error: 'Arquivo indisponível.' }, { status: 503 });
    const preview = body.previewOnly === true;
    if (preview && target.format === 'zip') return NextResponse.json({ error: 'ZIP não possui prévia 3D.' }, { status: 400 });
    const { data: signed, error: signError } = await db.storage.from(bucket).createSignedUrl(target.storage_path, 60, { download: preview ? false : target.file_name });
    if (signError || !signed?.signedUrl) return NextResponse.json({ error: 'Não foi possível preparar o arquivo.' }, { status: 503 });
    const { data: recorded, error: recordError } = await db.rpc('studio_record_user_download', { p_file_id: target.id, p_visitor_hash: visitorHash, p_preview: preview, p_user_id: user?.id || null });
    if (!recordError && recorded !== true) return NextResponse.json({ error: 'Download indispon?vel ou limite atingido. Tente novamente mais tarde.' }, { status: 429 });
    if (recordError) return NextResponse.json({ error: recordError.code === 'P0001' ? 'Limite de downloads atingido. Tente novamente em uma hora.' : 'Download temporariamente indisponível.' }, { status: recordError.code === 'P0001' ? 429 : 503 });
    return NextResponse.json({ signedUrl: signed.signedUrl, fileName: target.file_name, format: target.format }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Solicitação de download inválida.' }, { status: 400 });
  }
}
