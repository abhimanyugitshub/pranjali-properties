import type { MetadataRoute } from 'next';
import { getAppOrigin } from '@/lib/supabase/config';
import { publicSupabase } from '@/lib/supabase/clients';
import { editorialHref, type Section } from '@/lib/editorial/model';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getAppOrigin();
  if (!origin) return [];
  const client = publicSupabase();
  const result = client ? await client.rpc('editorial_sitemap') : null;
  if (result?.error) throw new Error('Could not load published articles for the sitemap.');
  const entries = (result?.data ?? []) as { section: Section; slug: string; modifiedAt: string }[];
  return ['/', '/properties', '/news', '/blogs'].map((path) => ({ url: origin + path })).concat(
    entries.map((entry) => ({ url: origin + editorialHref(entry.section, entry.slug), lastModified: entry.modifiedAt })),
  );
}
