'use client';
import { supabase } from '@/lib/supabase';
import { safeAuthNext } from '@/lib/auth-redirect';

function callback(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeAuthNext(next))}`;
}
function passwordRule(password: string) {
  if (password.length < 12 || password.length > 128) throw Error('Use uma senha de 12 a 128 caracteres.');
}
export async function loginWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}
export async function registerAccount(email: string, password: string, displayName: string, next: string) {
  passwordRule(password);
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName.trim().slice(0,100) }, emailRedirectTo: callback(next) } });
  if (error) throw error;
  return data;
}
export async function sendPasswordRecovery(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback('/conta?mode=password') });
  if (error) throw error;
}
export async function changePassword(password: string) {
  passwordRule(password);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  const others = await supabase.auth.signOut({ scope: 'others' });
  if (others.error) throw others.error;
}
