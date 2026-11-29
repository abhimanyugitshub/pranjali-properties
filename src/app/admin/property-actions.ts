'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/supabase/owner';
import { uuidPattern } from '@/lib/supabase/media';
import { basics, configurationFields, detailsFields, listingFields, parseFields, privateFields, publicLocationFields, validatePrice, type ActionResult, type MediaChoice } from '@/lib/admin/fields';
import { actionError } from '@/lib/admin/repository';
import { purgeRetiredMedia } from '@/lib/admin/media-cleanup';

export async function createListing(_: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireOwner();
  let values;
  try { values = parseFields(form, basics); }
  catch (error) { return { error: (error as Error).message }; }
  const result = await client.rpc('admin_create_property', {
    p_title: values.title, p_type: values.property_type, p_transaction: values.transaction_type, p_locality: values.locality,
  });
  if (result.error || typeof result.data !== 'string') return { error: actionError(result.error?.code) };
  redirect('/admin/properties/' + result.data + '/edit?notice=created');
}

export async function saveListing(id: string, revision: number, _: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireOwner();
  if (!uuidPattern.test(id) || !Number.isInteger(revision) || revision < 1) return { error: 'Invalid listing revision.' };
  let listing, configurations, media: MediaChoice[], details;
  try {
    listing = parseFields(form, [...listingFields, ...detailsFields, ...publicLocationFields]);
    validatePrice(listing);
    details = parseFields(form, privateFields);
    if ((details.latitude === null) !== (details.longitude === null)) throw new Error('Enter both private coordinates or leave both blank.');
    const count = Number(form.get('configuration-count'));
    if (!Number.isInteger(count) || count < 0 || count > 30) throw new Error('A listing can hold up to 30 configurations.');
    configurations = Array.from({ length: count }, (_, index) => {
      const configuration = parseFields(form, configurationFields, 'config-' + index + '-');
      validatePrice(configuration);
      return configuration;
    });
    const ids = form.getAll('media-id').map(String);
    if (ids.length > 60 || ids.some((id) => !uuidPattern.test(id))) throw new Error('Invalid file selection.');
    media = ids.map((id) => ({ id, approved: form.has('approve-' + id), is_cover: form.get('cover') === id }));
  } catch (error) {
    return { error: (error as Error).message };
  }
  const result = await client.rpc('admin_save_property', {
    p_id: id, p_revision: revision, p_listing: listing, p_configurations: configurations, p_media: media, p_private: details,
  });
  if (result.error) return { error: actionError(result.error.code) };
  await purgeRetiredMedia(client, id);
  revalidatePath('/admin');
  redirect('/admin/properties/' + id + '/edit?notice=saved');
}

export async function changeListingStatus(id: string, revision: number, action: string, _: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireOwner();
  if (!uuidPattern.test(id) || !Number.isInteger(revision) || revision < 1 || !['published','unpublished','archived'].includes(action)) {
    return { error: 'Invalid listing action.' };
  }
  if (!form.has('confirm-action')) return { error: 'Check the confirmation box to continue.' };
  const result = await client.rpc('admin_property_transition', {
    p_id: id, p_revision: revision, p_action: action, p_confirm_location: form.has('confirm-location'),
  });
  if (result.error) return { error: actionError(result.error.code) };
  if (action === 'published') await purgeRetiredMedia(client, id);
  revalidatePath('/admin');
  redirect('/admin/properties/' + id + '/edit?notice=' + action);
}
