'use client';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_SITE_SETTINGS } from '@/lib/constants';
import type { StoreSettings } from '@/lib/types';

export function useStoreMode() {
  const client = useQueryClient();
  const query = useQuery<StoreSettings>({
    queryKey: ['store-settings'],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/store-settings', { cache: 'no-store', signal });
      if (!response.ok) throw Error('Configuração temporariamente indisponível.');
      return response.json();
    },
    staleTime: 3000, refetchInterval: 10000, refetchOnWindowFocus: true, retry: 1,
  });
  useEffect(() => {
    const invalidate = () => { void client.invalidateQueries({ queryKey: ['store-settings'] }); };
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('am3d-settings') : null;
    if (channel) channel.onmessage = invalidate;
    window.addEventListener('am3d:settings', invalidate);
    return () => { channel?.close(); window.removeEventListener('am3d:settings', invalidate); };
  }, [client]);
  const settings = query.data || { ...DEFAULT_SITE_SETTINGS, store_enabled: false };
  return { settings, enabled: !query.isError && settings.store_enabled === true, loading: query.isPending };
}

export function notifySettingsChanged() {
  window.dispatchEvent(new Event('am3d:settings'));
  if (typeof BroadcastChannel !== 'undefined') { const c = new BroadcastChannel('am3d-settings'); c.postMessage('refresh'); c.close(); }
}
