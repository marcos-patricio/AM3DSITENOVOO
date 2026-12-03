'use client';

import React from 'react';
import Link from 'next/link';
import { LogIn, LogOut, Bookmark, Heart, SlidersHorizontal } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface StudioAccountBarProps {
  user: { id: string; email: string } | null;
  dark?: boolean;
  redirectPath?: string;
}

export default function StudioAccountBar({
  user,
  dark = false,
  redirectPath = '/modelos-3d',
}: StudioAccountBarProps) {
  const handleGoogleSignIn = async () => {
    const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
      redirectPath
    )}`;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callbackUrl },
    });
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.reload();
  };

  const pillCls = dark
    ? 'inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#1f1f1f] px-3 py-1.5 text-[11.5px] font-medium text-white/85 hover:border-[#ffad47]/50 hover:text-white transition-colors'
    : 'inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-primary/40 hover:text-primary transition-colors shadow-2xs';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href="/modelos-3d/personalizar" className={pillCls}>
        <SlidersHorizontal className={`h-3.5 w-3.5 ${dark ? 'text-[#ffad47]' : 'text-primary'}`} />
        <span>Personalizador</span>
      </Link>
      <Link href="/modelos-3d/favoritos" className={pillCls}>
        <Heart className={`h-3.5 w-3.5 ${dark ? 'text-[#ffad47]' : 'text-primary'}`} />
        <span>Favoritos</span>
      </Link>
      <Link href="/modelos-3d/biblioteca" className={pillCls}>
        <Bookmark className={`h-3.5 w-3.5 ${dark ? 'text-[#ffad47]' : 'text-primary'}`} />
        <span>Minha Biblioteca</span>
      </Link>

      {user ? (
        <button
          type="button"
          onClick={handleSignOut}
          className={pillCls}
          title={`Conectado como ${user.email}`}
        >
          <span className="max-w-[130px] truncate">{user.email}</span>
          <LogOut className="h-3.5 w-3.5 opacity-60" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleGoogleSignIn}
          className={
            dark
              ? 'inline-flex items-center gap-1.5 rounded-xl bg-[#ffad47] px-3 py-1.5 text-[11.5px] font-semibold text-[#0b0b0b]'
              : 'inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90'
          }
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>Entrar com Google</span>
        </button>
      )}
    </div>
  );
}
