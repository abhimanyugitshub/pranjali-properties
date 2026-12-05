import 'server-only';

import { publicSupabase, ownerSupabase } from '@/lib/supabase/clients';
import { ownerPhase } from '@/lib/supabase/owner';
import { mediaWriter } from '@/lib/supabase/media-writer';
import { editorialBucket, imageIdPattern, supportedImageTypes } from './model';

export async function editorialImage(id: string, owner = false) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  if (owner) headers.set('X-Robots-Tag', 'noindex, nofollow');
  const missing = () => new Response(null, { status: 404, headers });
  if (id.length !== 36 || !imageIdPattern.test(id)) return missing();

  let record;
  if (owner) {
    const client = await ownerSupabase();
    if (!client || await ownerPhase(client) !== 'verified') return missing();
    record = await client.rpc('editorial_owner_image', { p_id: id });
  } else {
    const client = publicSupabase();
    if (!client) return missing();
    record = await client.rpc('editorial_public_image', { p_id: id });
  }

  const { data, error } = record;
  if (error || !data || typeof data.object_path !== 'string') return missing();
  const extension = supportedImageTypes.get(data.mime_type);
  const [article, filename, extra] = data.object_path.split('/');
  if (!extension || article.length !== 36 || !imageIdPattern.test(article) || filename !== id + '.' + extension || extra !== undefined) return missing();
  const writer = mediaWriter();
  if (!writer) return new Response(null, { status: 503, headers });
  const download = await writer.storage.from(editorialBucket).download(data.object_path);
  if (download.error || !download.data) return missing();
  headers.set('Content-Type', data.mime_type);
  headers.set('Content-Disposition', 'inline');
  return new Response(download.data.stream(), { headers });
}
