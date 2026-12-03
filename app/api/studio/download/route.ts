import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase-server';
import { checkUserEntitlement, isMissingTableError, isUuid } from '@/lib/studio/server';
import { FALLBACK_DIGITAL_MODELS } from '@/lib/studio/constants';
import type { DigitalModel, DigitalModelFile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : '';
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    const mode = body.mode === 'bundle' ? 'bundle' : 'single';
    const previewOnly = Boolean(body.previewOnly);

    if (!modelId || !isUuid(modelId)) {
      return NextResponse.json({ error: 'Identificador de modelo inválido.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const db = createSupabaseAdminClient() || supabase;

    const { data: dbModel, error: modelError } = await db
      .from('digital_models')
      .select('*')
      .eq('id', modelId)
      .eq('active', true)
      .maybeSingle();

    const model =
      !isMissingTableError(modelError) && dbModel
        ? (dbModel as DigitalModel)
        : FALLBACK_DIGITAL_MODELS.find((m) => m.id === modelId) || null;

    if (!model) {
      return NextResponse.json({ error: 'Modelo digital não encontrado.' }, { status: 404 });
    }

    const entitled = await checkUserEntitlement(model, user?.id, user?.email);
    if (!entitled) {
      return NextResponse.json(
        {
          error:
            'Este modelo é premium. Solicite a liberação na sua biblioteca ou realize a compra antes de baixar os arquivos.',
        },
        { status: 403 }
      );
    }

    if (isMissingTableError(modelError)) {
      return NextResponse.json(
        {
          error:
            'Arquivo digital aguardando envio ou migração SQL no painel Admin -> AM3D Studio.',
        },
        { status: 404 }
      );
    }

    const { data: filesData } = await db
      .from('digital_model_files')
      .select('*')
      .eq('model_id', model.id)
      .order('is_primary', { ascending: false });

    const files = (filesData as DigitalModelFile[] | null) || [];
    if (files.length === 0) {
      return NextResponse.json(
        { error: 'Nenhum arquivo STL/3MF foi anexado a este modelo ainda.' },
        { status: 404 }
      );
    }

    const xForwardedFor = req.headers.get('x-forwarded-for');
    const ip = req.headers.get('x-real-ip') || (xForwardedFor ? xForwardedFor.split(',')[0] : '');
    const ua = req.headers.get('user-agent') || '';

    const recordDownload = async (format: string, usedFileId?: string) => {
      if (previewOnly) return;
      await db.from('digital_downloads').insert({
        user_id: user?.id || null,
        model_id: model.id,
        file_id: usedFileId || null,
        format,
        source: mode === 'bundle' ? 'bundle' : 'catalog',
        ip_address: ip.slice(0, 64),
        user_agent: ua.slice(0, 240),
      });
      await db
        .from('digital_models')
        .update({ downloads_count: Number(model.downloads_count || 0) + 1 })
        .eq('id', model.id);
    };

    if (mode === 'bundle') {
      const adminClient = createSupabaseAdminClient();
      if (!adminClient) {
        return NextResponse.json(
          { error: 'Configuração de storage privado indisponível no servidor.' },
          { status: 500 }
        );
      }

      const zip = new JSZip();
      for (const f of files) {
        if (!f.storage_path) continue;
        const { data: blobData, error: dlErr } = await adminClient.storage
          .from('digital-files')
          .download(f.storage_path);
        if (!dlErr && blobData) {
          const buf = await blobData.arrayBuffer();
          zip.file(f.file_name, buf);
        }
      }

      zip.file(
        'LEIAME_AM3D_STUDIO.txt',
        `${model.title}\nSlug: ${model.slug}\nMaterial recomendado: ${model.recommended_material || 'PLA/PETG'}\nDimensões: ${model.dimensions_mm || 'Sob medida'}\n`
      );

      const zipBytes = await zip.generateAsync({ type: 'uint8array' });
      await recordDownload('zip');

      return new NextResponse(Buffer.from(zipBytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${model.slug}-am3d.zip"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const target =
      (fileId && isUuid(fileId) ? files.find((f) => f.id === fileId) : null) ||
      files.find((f) => f.is_primary) ||
      files[0];

    if (!target || !target.storage_path) {
      return NextResponse.json({ error: 'Arquivo selecionado indisponível.' }, { status: 404 });
    }

    const storageClient = createSupabaseAdminClient() || supabase;
    const { data: signed, error: signErr } = await storageClient.storage
      .from('digital-files')
      .createSignedUrl(target.storage_path, 90, {
        download: previewOnly ? false : target.file_name,
      });

    if (signErr || !signed?.signedUrl) {
      return NextResponse.json(
        { error: 'Não foi possível gerar o link seguro de download.' },
        { status: 500 }
      );
    }

    await recordDownload(target.format, target.id);

    return NextResponse.json({
      signedUrl: signed.signedUrl,
      fileName: target.file_name,
      format: target.format,
    });
  } catch (err) {
    console.error('POST /api/studio/download error:', err);
    return NextResponse.json({ error: 'Erro ao processar download.' }, { status: 500 });
  }
}
