import React from 'react';
import { notFound } from 'next/navigation';
import { getStudioModelBySlug } from '@/lib/studio/server';
import StudioModelDetailClient from '@/components/studio/StudioModelDetailClient';

export const dynamic = 'force-dynamic';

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
    />
  );
}
