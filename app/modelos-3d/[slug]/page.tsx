import React from 'react';
import { notFound } from 'next/navigation';
import { getStudioModelBySlug, getRelatedStudioModels } from '@/lib/studio/server';
import type { Metadata } from 'next';
import StudioModelDetailClient from '@/components/studio/StudioModelDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { model } = await getStudioModelBySlug(slug);
  if (!model) return { title: 'Modelo não encontrado | AM3DBR' };
  return { title: `${model.title} | Modelos 3D AM3DBR`, description: model.description.slice(0, 160), alternates: { canonical: `/modelos-3d/${model.slug}` } };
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
    <StudioModelDetailClient
      model={data.model}
      files={data.files}
      versions={data.versions}
      user={data.user}
      related={await getRelatedStudioModels(data.model.id)}
    />
  );
}
