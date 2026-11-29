import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { freshFetch } from './clients';
import { getSupabaseConfig } from './config';

export function mediaWriter() {
  const config = getSupabaseConfig();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!config || !secret) return null;

  return createClient(config.url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: freshFetch },
  });
}
