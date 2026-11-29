import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getAppOrigin, getSupabaseConfig } from './config';

export const freshFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' });

export function publicSupabase() {
  const config = getSupabaseConfig();
  return config ? createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: freshFetch },
  }) : null;
}

export function ownerCookieOptions() {
  const origin = getAppOrigin();
  return { httpOnly: true, sameSite: 'lax' as const, secure: origin ? origin.startsWith('https:') : process.env.NODE_ENV === 'production' };
}

export async function ownerSupabase() {
  const config = getSupabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: ownerCookieOptions(),
    global: { fetch: freshFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values) => {
        try {
          for (const { name, value, options } of values) cookieStore.set(name, value, options);
        } catch { /* Server Components are read-only. Proxy handles refresh there. */ }
      },
    },
  });
}
