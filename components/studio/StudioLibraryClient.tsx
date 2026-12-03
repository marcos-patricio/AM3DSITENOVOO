'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Clock, Heart, Loader2, LogIn, SlidersHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import StoreLayout from '@/components/store/StoreLayout';
import { useViewport } from '@/hooks/use-viewport';
import { supabase } from '@/lib/supabase';
import DigitalModelCard from './DigitalModelCard';
import StudioAccountBar from './StudioAccountBar';
import type { DigitalDownload, DigitalEntitlement, DigitalModel, ModelConfiguration } from '@/lib/types';

interface StudioLibraryClientProps {
  initialTab: 'biblioteca' | 'favoritos';
  initialUser: { id: string; email: string } | null;
}

export default function StudioLibraryClient({
  initialTab,
  initialUser,
}: StudioLibraryClientProps) {
  const { isMobile } = useViewport();
  const dark = isMobile;

  const [tab, setTab] = useState<'favoritos' | 'liberacoes' | 'downloads' | 'custom'>(
    initialTab === 'favoritos' ? 'favoritos' : 'liberacoes'
  );
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(initialUser);
  const [favorites, setFavorites] = useState<Array<{ id: string; digital_models?: DigitalModel }>>([]);
  const [entitlements, setEntitlements] = useState<DigitalEntitlement[]>([]);
  const [downloads, setDownloads] = useState<DigitalDownload[]>([]);
  const [configs, setConfigs] = useState<ModelConfiguration[]>([]);

  const loadLibrary = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/studio/library');
      const json = await res.json();
      setUser(json.user || null);
      setFavorites(json.favorites || []);
      setEntitlements(json.entitlements || []);
      setDownloads(json.downloads || []);
      setConfigs(json.configurations || []);
    } catch {
      toast.error('Erro ao carregar sua biblioteca.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLibrary();
  }, []);

  const handleGoogleSignIn = async () => {
    const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
      initialTab === 'favoritos' ? '/modelos-3d/favoritos' : '/modelos-3d/biblioteca'
    )}`;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callbackUrl },
    });
  };

  const handleDeleteConfig = async (id: string) => {
    await fetch(`/api/studio/configurations?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    setConfigs((prev) => prev.filter((c) => c.id !== id));
    toast.success('Configuração removida.');
  };

  const surfaceCls = dark
    ? 'rounded-2xl border border-white/10 bg-[#1a1a1f] p-4'
    : 'rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs';

  return (
    <StoreLayout>
      <div className={dark ? 'space-y-4 pb-8' : 'min-h-screen bg-gray-50/60 py-8 pb-20'}>
        <div className={dark ? 'space-y-4' : 'mx-auto max-w-6xl px-4 sm:px-6 space-y-5'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/modelos-3d"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                dark ? 'text-white/75 hover:text-[#ffad47]' : 'text-gray-600 hover:text-primary'
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar ao AM3D Studio</span>
            </Link>
            <StudioAccountBar user={user} dark={dark} redirectPath="/modelos-3d/biblioteca" />
          </div>

          <div className={surfaceCls}>
            <h1 className={`text-lg font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
              {initialTab === 'favoritos' ? 'Meus Modelos Favoritos' : 'Minha Biblioteca Digital AM3D'}
            </h1>
            <p className={`mt-1 text-xs ${dark ? 'text-white/60' : 'text-gray-500'}`}>
              Acesse modelos liberados, favoritos, histórico de downloads e peças personalizadas salvas.
            </p>

            {!user && !loading ? (
              <div className="mt-6 text-center py-6 space-y-3">
                <p className={`text-xs ${dark ? 'text-white/70' : 'text-gray-600'}`}>
                  Faça login com sua conta Google para sincronizar sua biblioteca entre celular e computador.
                </p>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold ${
                    dark ? 'bg-[#ffad47] text-[#111114]' : 'bg-primary text-white'
                  }`}
                >
                  <LogIn className="h-4 w-4" />
                  <span>Entrar com Google</span>
                </button>
              </div>
            ) : loading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    { id: 'favoritos', label: `Favoritos (${favorites.length})`, icon: Heart },
                    { id: 'liberacoes', label: `Acessos (${entitlements.length})`, icon: Bookmark },
                    { id: 'downloads', label: `Downloads (${downloads.length})`, icon: Clock },
                    { id: 'custom', label: `Customizações (${configs.length})`, icon: SlidersHorizontal },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id as typeof tab)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                          active
                            ? dark
                              ? 'bg-[#ffad47] text-[#111114]'
                              : 'bg-primary text-white'
                            : dark
                            ? 'border border-white/10 bg-[#121215] text-white/75'
                            : 'border border-gray-200 bg-gray-50 text-gray-700'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5">
                  {tab === 'favoritos' && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {favorites.map((fav) =>
                        fav.digital_models ? (
                          <DigitalModelCard
                            key={fav.id}
                            model={{ ...fav.digital_models, user_is_favorite: true }}
                            dark={dark}
                          />
                        ) : null
                      )}
                      {favorites.length === 0 && (
                        <p className={`col-span-full text-xs ${dark ? 'text-white/55' : 'text-gray-500'}`}>
                          Você ainda não favoritou nenhum modelo 3D.
                        </p>
                      )}
                    </div>
                  )}

                  {tab === 'liberacoes' && (
                    <div className="space-y-2.5">
                      {entitlements.map((ent) => (
                        <div
                          key={ent.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                            dark ? 'border-white/10 bg-[#121215]' : 'border-gray-200 bg-gray-50'
                          }`}
                        >
                          <div>
                            <p className={`text-xs font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                              {ent.digital_models?.title || ent.model_id}
                            </p>
                            <span className="text-[11px] uppercase opacity-70">
                              Status: {ent.status} • Origem: {ent.source}
                            </span>
                          </div>
                          {ent.digital_models?.slug && (
                            <Link
                              href={`/modelos-3d/${ent.digital_models.slug}`}
                              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                                dark ? 'bg-[#ffad47] text-[#111114]' : 'bg-primary text-white'
                              }`}
                            >
                              Abrir
                            </Link>
                          )}
                        </div>
                      ))}
                      {entitlements.length === 0 && (
                        <p className={`text-xs ${dark ? 'text-white/55' : 'text-gray-500'}`}>
                          Nenhuma licença ou solicitação registrada nesta conta ainda.
                        </p>
                      )}
                    </div>
                  )}

                  {tab === 'downloads' && (
                    <div className="space-y-2">
                      {downloads.map((dl) => (
                        <div
                          key={dl.id}
                          className={`flex items-center justify-between rounded-xl border p-3 text-xs ${
                            dark ? 'border-white/10 bg-[#121215]' : 'border-gray-200 bg-gray-50'
                          }`}
                        >
                          <div>
                            <p className={`font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                              {dl.digital_models?.title || dl.model_id}
                            </p>
                            <span className="text-[11px] opacity-65">
                              Formato {dl.format.toUpperCase()} • {new Date(dl.created_at).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          {dl.digital_models?.slug && (
                            <Link
                              href={`/modelos-3d/${dl.digital_models.slug}`}
                              className="text-xs font-bold text-primary hover:underline"
                            >
                              Ver modelo
                            </Link>
                          )}
                        </div>
                      ))}
                      {downloads.length === 0 && (
                        <p className={`text-xs ${dark ? 'text-white/55' : 'text-gray-500'}`}>
                          Nenhum download registrado nesta conta ainda.
                        </p>
                      )}
                    </div>
                  )}

                  {tab === 'custom' && (
                    <div className="space-y-2.5">
                      {configs.map((cfg) => (
                        <div
                          key={cfg.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                            dark ? 'border-white/10 bg-[#121215]' : 'border-gray-200 bg-gray-50'
                          }`}
                        >
                          <div>
                            <p className={`text-xs font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>
                              {cfg.title}
                            </p>
                            <span className="text-[11px] opacity-65">
                              Gerador: {cfg.generator_slug} • {new Date(cfg.created_at).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/modelos-3d/personalizar/${cfg.generator_slug}`}
                              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                                dark ? 'bg-[#ffad47] text-[#111114]' : 'bg-primary text-white'
                              }`}
                            >
                              Reabrir
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDeleteConfig(cfg.id)}
                              className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg"
                              title="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {configs.length === 0 && (
                        <p className={`text-xs ${dark ? 'text-white/55' : 'text-gray-500'}`}>
                          Você ainda não salvou nenhuma peça customizada.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </StoreLayout>
  );
}
