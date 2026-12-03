import { NextRequest, NextResponse } from 'next/server';
import { getStudioModelBySlug } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const data = await getStudioModelBySlug(slug);
    if (!data.model) {
      return NextResponse.json({ error: 'Modelo digital não encontrado.' }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch (err) {
    console.error('GET /api/studio/models/[slug] error:', err);
    return NextResponse.json({ error: 'Erro ao carregar modelo digital.' }, { status: 500 });
  }
}
