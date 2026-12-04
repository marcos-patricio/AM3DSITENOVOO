import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { cache } from 'react';
import type { User } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kyzpcxawbnmztichlwrl.supabase.co';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_1dvXRJuFbOiSai6LlFoiqg_6b1UGww6';

export function getAuthorizedAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'marcos.patricio1998@gmail.com')
    .toLowerCase()
    .trim();
}

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(values) {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
        catch { /* Middleware persists refresh cookies before read-only RSC rendering. */ }
      },
    },
  });
}

// React cache is scoped to this server render, never shared between visitors.
export const getRequestUser = cache(async (): Promise<User | null> => {
  try {
    const client = await createSupabaseServerClient();
    const { data: { user }, error } = await client.auth.getUser();
    return error ? null : user;
  } catch { return null; }
});

export function isAdminUser(user: User | null): user is User {
  return Boolean(user?.id && user.email_confirmed_at && user.email?.toLowerCase().trim() === getAuthorizedAdminEmail());
}

export function createSupabaseAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) return null;
  return createClient(SUPABASE_URL, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function requireAdminUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !isAdminUser(user)) {
    return { authorized: false as const, user: null, supabase };
  }

  return {
    authorized: true as const,
    user,
    supabase: createSupabaseAdminClient() || supabase,
  };
}
