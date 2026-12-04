import { NextRequest, NextResponse } from 'next/server';
import { getStudioCatalogServerData } from '@/lib/studio/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = (sp.get('q') || '').toLowerCase().trim();
    const category = sp.get('category') || '';
    const collection = sp.get('collection') || '';
    const pricing = sp.get('pricing') || 'all';
    const customizable = sp.get('customizable') === 'true';
    const license = sp.get('license') || '';
    const sort = sp.get('sort') || 'featured';

    const data = await getStudioCatalogServerData();
    let filtered = data.models.filter((m) => {
      if (category && m.digital_categories?.slug !== category && m.category_id !== category) return false;
      if (collection && m.digital_collections?.slug !== collection && m.collection_id !== collection) return false;
      if (pricing === 'free' && !m.is_free) return false;
      if (pricing === 'paid' && m.is_free) return false;
      if (customizable && !m.is_customizable) return false;
      if (license && m.digital_licenses?.license_type !== license) return false;
      if (q) {
        const hay = `${m.title} ${m.subtitle || ''} ${m.description} ${m.tags.join(' ')} ${
          m.recommended_material || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === 'popular') {
      filtered = [...filtered].sort((a, b) => (a.popularity_order??Infinity)-(b.popularity_order??Infinity));
    } else if (sort === 'newest') {
      filtered = [...filtered].sort((a, b) => Number(b.is_new) - Number(a.is_new));
    } else if (sort === 'price_asc') {
      filtered = [...filtered].sort((a, b) => a.price - b.price);
    }

    return NextResponse.json({
      models: filtered,
      categories: data.categories,
      collections: data.collections,
      licenses: data.licenses,
      generators: data.generators,
      settings: data.settings,
    });
  } catch (err) {
    console.error('GET /api/studio/models error:', err);
    return NextResponse.json({ error: 'Erro ao listar modelos digitais.' }, { status: 500 });
  }
}
