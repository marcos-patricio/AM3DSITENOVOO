import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { isValidUUID } from '@/lib/security';
import { Product } from '@/lib/types';
import { BRAND_LOGO_URL } from '@/lib/constants';
import { getProductBasePrice } from '@/lib/pricing';
import ProductDetailsClient from '@/components/store/ProductDetailsClient';
import { notFound } from 'next/navigation';
import { pageMetadata, breadcrumbSchema } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';

export const dynamic = 'force-dynamic';

async function getProductById(id: string): Promise<Product | null> {
  if (!id || !isValidUUID(id)) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from('products')
      .select('*, categories(*)')
      .eq('id', id)
      .eq('active', true)
      .maybeSingle();
    return (data as Product) || null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await getProductById(id);

  if (!product) {
    return {
      title: 'Produto não encontrado',
      robots: { index: false, follow: false },
    };
  }

  const price = getProductBasePrice(product);
  const priceDesc = price !== null ? ` — R$ ${price.toFixed(2).replace('.', ',')}` : ' — Sob consulta';
  const desc = (product.description || product.full_description || 'Peça personalizada em impressão 3D.') + priceDesc;

  return {
    ...pageMetadata(product.name, desc.slice(0, 160), `/produtos/${product.id}`),
    openGraph: {
      title: `${product.name} | AM3D Impressões`,
      description: desc.slice(0, 160),
      images: product.image_url ? [product.image_url] : [BRAND_LOGO_URL],
    },
  };
}

export default async function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const initialProduct = await getProductById(id);
  if (!initialProduct) notFound();

  const jsonLd = initialProduct
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: initialProduct.name,
        description: initialProduct.description || initialProduct.full_description || initialProduct.name,
        image: initialProduct.image_url || undefined,
        sku: initialProduct.sku || initialProduct.id,
        brand: {
          '@type': 'Brand',
          name: 'AM3D Impressões',
        },
        ...(getProductBasePrice(initialProduct) !== null
          ? {
              offers: {
                '@type': 'Offer',
                priceCurrency: 'BRL',
                price: getProductBasePrice(initialProduct),
                availability: initialProduct.out_of_stock
                  ? 'https://schema.org/OutOfStock'
                  : 'https://schema.org/InStock',
              },
            }
          : {}),
      }
    : null;

  return (
    <>
      {jsonLd && <JsonLd data={jsonLd} />}
      <JsonLd data={breadcrumbSchema([{ name: 'Início', path: '/' }, { name: 'Produtos', path: '/produtos' }, { name: initialProduct.name, path: `/produtos/${id}` }])} />
      <Suspense fallback={null}>
        <ProductDetailsClient productId={id} initialProduct={initialProduct} />
      </Suspense>
    </>
  );
}
