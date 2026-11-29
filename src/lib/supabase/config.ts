import 'server-only';

function permittedOrigin(value: string) {
  const url = new URL(value);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Use an HTTPS origin, or HTTP on loopback for local development.');
  }
  return url.origin;
}

export function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url && !key && process.env.SUPABASE_REQUIRED !== '1') return null;
  if (!url || !key) throw new Error('Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');
  if (!key.startsWith('sb_publishable_')) {
    let role: unknown;
    try {
      const parts = key.split('.');
      if (parts.length === 3) role = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role;
    } catch { /* A malformed token is rejected below. */ }
    if (role !== 'anon') throw new Error('Use a Supabase publishable or legacy anon key.');
  }
  return { url: permittedOrigin(url), key };
}

export function getAppOrigin() {
  const value = process.env.APP_ORIGIN?.trim();
  return value ? permittedOrigin(value) : null;
}
