import React from 'react';
import { notFound } from 'next/navigation';
import { getStudioModelBySlug, getRelatedStudioModels } from '@/lib/studio/server';
import type { Metadata } from 'next';
import StudioModelDetailClient from '@/components/studio/StudioModelDetailClient';
import { pageMetadata, breadcrumbSchema } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { model } = await getStudioModelBySlug(slug);
  if (!model) return { title: 'Modelo não encontrado', robots: { index: false, follow: false } };
  return pageMetadata(`${model.title} — modelo 3D`, model.description.slice(0, 160) || `Arquivos e orientações de impressão do modelo ${model.title} no AM3D Studio.`, `/modelos-3d/${model.slug}`);
}

export default async function Modelo3DDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getStudioModelBySlug(slug);

  if (!data.model) {
    notFound();
  }

  return (
    <>
    <JsonLd data={breadcrumbSchema([{ name: 'Início', path: '/' }, { name: 'Modelos 3D', path: '/modelos-3d' }, { name: data.model.title, path: `/modelos-3d/${data.model.slug}` }])} />
    <StudioModelDetailClient
      model={data.model}
      files={data.files}
      versions={data.versions}
      user={data.user}
      related={await getRelatedStudioModels(data.model.id)}
    />
    </>
  );
}
