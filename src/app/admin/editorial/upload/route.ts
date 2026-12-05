import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { getAppOrigin } from '@/lib/supabase/config';
import { ownerSupabase } from '@/lib/supabase/clients';
import { ownerAccess } from '@/lib/supabase/owner';
import { mediaWriter } from '@/lib/supabase/media-writer';
import { mediaLimit, multipartLimit, validMedia } from '@/lib/supabase/media';
import { editorialBucket, imageIdPattern, isSection } from '@/lib/editorial/model';

const reply = (data: object, status: number) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } });

export async function POST(request: Request) {
  if (request.headers.get('origin') !== (getAppOrigin() ?? new URL(request.url).origin)) return reply({ error: 'Invalid request origin.' }, 403);
  const client = await ownerSupabase();
  if (!client) return reply({ error: 'Owner sign-in is unavailable.' }, 503);
  const access = await ownerAccess(client);
  if (access.phase !== 'verified') return reply({ error: 'Verified owner access is required.' }, access.phase === 'signed-out' ? 401 : 403);
  const length = request.headers.get('content-length');
  if (!length || !/^\d+$/.test(length)) return reply({ error: 'A request length is required.' }, 411);
  if (Number(length) > multipartLimit) return reply({ error: 'Choose an image under 4 MiB.' }, 413);
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) return reply({ error: 'Use a multipart upload.' }, 415);

  let form: FormData;
  try { form = await request.formData(); } catch { return reply({ error: 'The upload could not be read.' }, 400); }
  const article = form.get('article');
  const section = form.get('section');
  const revision = Number(form.get('revision'));
  const file = form.get('file');
  if (typeof article !== 'string' || article.length !== 36 || !imageIdPattern.test(article) ||
    typeof section !== 'string' || !isSection(section) || !Number.isSafeInteger(revision) || revision < 1 || !(file instanceof File)) {
    return reply({ error: 'Choose an article and an image.' }, 400);
  }
  if (file.size > mediaLimit) return reply({ error: 'Choose an image under 4 MiB.' }, 413);
  const content = Buffer.from(await file.arrayBuffer());
  if (!validMedia('photo', file.type, content)) return reply({ error: 'Choose a valid JPEG, PNG or WebP image.' }, 415);
  const { data, error } = await client.rpc('editorial_owner', { p_section: section, p_id: article });
  if (error || !data?.item) return reply({ error: 'Article not found.' }, 404);
  if (data.item.revision !== revision || data.item.status === 'archived') return reply({ error: 'Reload this draft before uploading.' }, 409);
  if (data.images.length >= 40) return reply({ error: 'This article already has 40 uploaded images.' }, 400);

  let image: Buffer;
  try {
    image = await sharp(content, { limitInputPixels: 32_000_000, failOn: 'error' })
      .autoOrient().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch { return reply({ error: 'The image could not be decoded. Try a smaller JPEG, PNG or WebP.' }, 415); }
  if (image.length > mediaLimit) return reply({ error: 'The optimised image is too large.' }, 413);

  const writer = mediaWriter();
  if (!writer) return reply({ error: 'Editorial image storage is not configured.' }, 503);
  const id = randomUUID();
  const path = article + '/' + id + '.webp';
  const bucket = writer.storage.from(editorialBucket);
  const mime = 'image/webp';
  const uploaded = await bucket.upload(path, Uint8Array.from(image), { contentType: mime, upsert: false });
  if (uploaded.error) return reply({ error: 'Image storage could not save the file.' }, 502);
  const receipt = await writer.rpc('editorial_register_image', { p_id: article, p_section: section, p_revision: revision,
    p_actor: access.userId, p_image: id, p_path: path, p_mime: mime, p_bytes: image.length });
  if (receipt.error) {
    if (['40001','42501','P0002','22023','23505','23514'].includes(receipt.error.code)) await bucket.remove([path]);
    return reply({ error: 'The image could not be attached. Reload the article before retrying.' }, 409);
  }
  return reply({ id }, 201);
}
