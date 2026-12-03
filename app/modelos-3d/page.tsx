import React from 'react';
import { getStudioCatalogServerData } from '@/lib/studio/server';
import StudioCatalogClient from '@/components/studio/StudioCatalogClient';

export const dynamic = 'force-dynamic';

export default async function Modelos3DPage() {
  const data = await getStudioCatalogServerData();

  return (
    <StudioCatalogClient
      initialModels={data.models}
      categories={data.categories}
      collections={data.collections}
      licenses={data.licenses}
      generators={data.generators}
      settings={data.settings}
      user={data.user}
    />
  );
}
