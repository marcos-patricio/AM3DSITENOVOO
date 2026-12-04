'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Category } from '@/lib/types';
import { useStoreMode } from '@/hooks/use-store-mode';
import { commercialPath } from '@/lib/store-mode-paths';
import DesktopHeader from '@/components/layout/DesktopHeader';
import MobileNavigation, { MobileTopBar } from '@/components/layout/MobileNavigation';
import Footer from './Footer';
import CartDrawer from './CartDrawer';
import CouponPopup from './CouponPopup';

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  const [cartOpen, setCartOpen] = useState(false);
  const path = usePathname(), { enabled, settings, loading } = useStoreMode();
  const commercial = enabled && !path.startsWith('/modelos') && path !== '/conta';
  useEffect(() => { const open = () => { if (commercial) setCartOpen(true); }; window.addEventListener('open-cart', open); return () => window.removeEventListener('open-cart', open); }, [commercial]);
  useEffect(() => { if (!commercial) setCartOpen(false); }, [commercial]);
  const { data: categories = [] } = useQuery<Category[]>({ queryKey: ['categories'], enabled: commercial, queryFn: async () => { const { data, error } = await supabase.from('categories').select('*').eq('active',true).order('order'); if (error) throw error; return data || []; } });
  const blocked = !enabled && commercialPath(path);
  return <div className="min-h-dvh bg-white text-gray-900 max-md:bg-[#121212] max-md:text-white">
    <div className="hidden md:block"><DesktopHeader onCartOpen={() => setCartOpen(true)} categories={commercial ? categories : []} settings={settings}/></div>
    <div className="md:hidden"><MobileTopBar onCartOpen={() => setCartOpen(true)} primaryColor={settings.mobile_primary_color}/></div>
    <main className="min-h-[60vh] max-md:mx-auto max-md:max-w-lg max-md:px-3.5 max-md:pt-4 max-md:pb-24">{blocked ? <section className="mx-auto max-w-xl space-y-4 px-4 py-16"><h1 className="text-2xl font-semibold">{loading ? 'Consultando disponibilidade…' : 'A loja está temporariamente indisponível'}</h1><p className="text-base opacity-70">Os modelos gratuitos e o AM3D Studio continuam disponíveis.</p><Link href="/modelos-3d" className="inline-flex rounded-lg bg-primary px-4 py-3 font-semibold text-white">Explorar modelos 3D</Link></section> : children}</main>
    <Footer settings={{ ...settings, store_enabled: enabled }}/>
    <div className="md:hidden"><MobileNavigation primaryColor={settings.mobile_primary_color}/></div>
    {commercial && <><CartDrawer open={cartOpen} onClose={() => setCartOpen(false)}/><div className="hidden md:block"><CouponPopup settings={settings}/></div></>}
  </div>;
}
