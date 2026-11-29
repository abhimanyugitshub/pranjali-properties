import { randomUUID } from 'node:crypto';
import { getAppOrigin } from '@/lib/supabase/config';
import { ownerSupabase } from '@/lib/supabase/clients';
import { ownerAccess } from '@/lib/supabase/owner';
import { mediaWriter } from '@/lib/supabase/media-writer';
import { actionError } from '@/lib/admin/repository';
import { mediaBucket, mediaKinds, mediaLimit, multipartLimit, uuidPattern, validMedia } from '@/lib/supabase/media';

const json = (data: object, status: number) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(request: Request) {
  const expectedOrigin = getAppOrigin() ?? new URL(request.url).origin;
  if (request.headers.get('origin') !== expectedOrigin) return json({ error: 'Invalid request origin.' }, 403);
  const client = await ownerSupabase();
  if (!client) return json({ error: 'Owner sign-in is unavailable.' }, 503);
  const access = await ownerAccess(client);
  const phase = access.phase;
  if (phase !== 'verified') return json({ error: 'Verified owner access is required.' }, phase === 'signed-out' ? 401 : 403);

  const length = request.headers.get('content-length');
  if (length === null || !/^\d+$/.test(length)) return json({ error: 'A request length is required.' }, 411);
  if (Number(length) > multipartLimit) return json({ error: 'The upload exceeds 4 MiB.' }, 413);
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) return json({ error: 'Use a multipart upload.' }, 415);

  let form: FormData;
  try { form = await request.formData(); } catch { return json({ error: 'The upload could not be read.' }, 400); }
  const propertyId = form.get('propertyId');
  const revision = Number(form.get('revision'));
  const kind = mediaKinds.find((item) => item === form.get('kind'));
  const label = form.get('label');
  const file = form.get('file');
  if (typeof propertyId !== 'string' || !uuidPattern.test(propertyId) || !Number.isSafeInteger(revision) || revision < 1 || !kind || typeof label !== 'string' || !label.trim() || label.trim().length > 160 || !(file instanceof File)) {
    return json({ error: 'Provide a property, media type, label and file.' }, 400);
  }
  if (file.size > mediaLimit) return json({ error: 'The upload exceeds 4 MiB.' }, 413);
  const content = new Uint8Array(await file.arrayBuffer());
  const extension = validMedia(kind, file.type, content);
  if (!extension) return json({ error: 'Choose an allowed file whose contents match its type.' }, 415);

  const { data: property, error: lookupError } = await client.from('property_working_copies')
    .select('revision').eq('property_id', propertyId).maybeSingle();
  if (lookupError) return json({ error: 'The property could not be checked.' }, 502);
  if (!property) return json({ error: 'Property not found.' }, 404);
  if (property.revision !== revision) return json({ error: actionError('40001') }, 409);

  const writer = mediaWriter();
  if (!writer) return json({ error: 'File uploads are unavailable until server storage is configured.' }, 503);
  const id = randomUUID();
  const path = propertyId + '/' + kind + '/' + id + '.' + extension;
  const bucket = writer.storage.from(mediaBucket);
  const uploaded = await bucket.upload(path, content, { contentType: file.type, upsert: false });
  if (uploaded.error) return json({ error: 'Supabase Storage could not save the file.' }, 502);

  const { error } = await writer.rpc('admin_register_media', {
    p_id: propertyId, p_revision: revision, p_actor: access.userId, p_media_id: id,
    p_kind: kind, p_path: path, p_label: label.trim(), p_mime: file.type, p_bytes: file.size,
  });
  if (error) {
    // A transport failure can arrive after Postgres commits. Only delete after
    // a definite rollback; ambiguous uploads are left private for reconciliation.
    if (['40001','42501','P0002','22023','23505','23514'].includes(error.code)) {
      const cleanup = await bucket.remove([path]);
      if (cleanup.error) console.error('Property media cleanup failed', { id });
    }
    return json({ error: actionError(error.code) }, error.code === '40001' ? 409 : 502);
  }
  return json({ id, approved: false }, 201);
}
