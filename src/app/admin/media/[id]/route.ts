import { ownerSupabase } from '@/lib/supabase/clients';
import { mediaWriter } from '@/lib/supabase/media-writer';
import { ownerPhase } from '@/lib/supabase/owner';
import { mediaBucket, uuidPattern } from '@/lib/supabase/media';

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
  };
  const { id } = await context.params;
  const client = await ownerSupabase();
  const missing = () => new Response(null, { status: 404, headers });
  if (!uuidPattern.test(id) || !client || await ownerPhase(client) !== 'verified') return missing();

  const { data } = await client.from('property_media').select('object_path,mime_type').eq('id', id)
    .is('retired_at', null).maybeSingle();
  if (!data) return missing();
  const storage = mediaWriter();
  if (!storage) return new Response(null, { status: 503, headers });
  const { data: file } = await storage.storage.from(mediaBucket).download(data.object_path);
  if (!file) return missing();
  const pdf = data.mime_type === 'application/pdf';
  return new Response(file, {
    headers: { ...headers, 'Content-Type': data.mime_type, 'Content-Disposition': pdf ? 'attachment; filename="property-document.pdf"' : 'inline' },
  });
}
