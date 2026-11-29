import { publicSupabase } from '@/lib/supabase/clients';
import { mediaWriter } from '@/lib/supabase/media-writer';
import { mediaBucket, mediaKinds, uuidPattern } from '@/lib/supabase/media';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const missing = () => new Response(null, { status: 404, headers: noStore });
const extensions = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['application/pdf', 'pdf'],
]);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id.length !== 36 || !uuidPattern.test(id)) return missing();
  const client = publicSupabase();
  if (!client) return missing();

  const { data, error } = await client.rpc('catalogue_media', { p_id: id });
  if (error) return new Response(null, { status: 502, headers: noStore });
  if (!data) return missing();

  const { object_path: objectPath, mime_type: mimeType, kind } = data;
  const extension = extensions.get(mimeType);
  const pdf = mimeType === 'application/pdf';
  if (typeof objectPath !== 'string' || !extension || !mediaKinds.some((value) => value === kind)
    || (kind === 'photo' && pdf) || (kind === 'brochure' && !pdf)) return missing();
  const [propertyId, directory, filename, extra] = objectPath.split('/');
  if (propertyId.length !== 36 || !uuidPattern.test(propertyId) || directory !== kind
    || filename !== `${id.toLowerCase()}.${extension}` || extra !== undefined) return missing();

  const storage = mediaWriter();
  if (!storage) return new Response(null, { status: 503, headers: noStore });
  const download = await storage.storage.from(mediaBucket).download(objectPath);
  if (download.error || !download.data) return missing();
  const disposition = pdf ? `attachment; filename="property-${kind}-${id.slice(0, 8)}.pdf"` : 'inline';
  return new Response(download.data.stream(), {
    headers: {
      ...noStore, 'Content-Type': mimeType, 'Content-Length': String(download.data.size), 'Content-Disposition': disposition,
      ...(pdf ? { 'Content-Security-Policy': "sandbox; default-src 'none'" } : {}),
    },
  });
}
