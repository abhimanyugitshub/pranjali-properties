import 'server-only';
import { mediaBucket } from '@/lib/supabase/media';
import { mediaWriter } from '@/lib/supabase/media-writer';
import type { requireOwner } from '@/lib/supabase/owner';

export async function purgeRetiredMedia(client: Awaited<ReturnType<typeof requireOwner>>, propertyId: string) {
  const writer = mediaWriter();
  if (!writer) return;
  try {
    const { data, error } = await client.from('property_media').select('id,object_path')
      .eq('property_id', propertyId).not('retired_at', 'is', null).is('purged_at', null).limit(60);
    if (error) throw error;
    if (!data.length) return;
    const { error: removalError } = await writer.storage.from(mediaBucket).remove(data.map((file) => file.object_path));
    if (removalError) throw removalError;
    const { error: receiptError } = await writer.from('property_media').update({ purged_at: new Date().toISOString() })
      .in('id', data.map((file) => file.id)).eq('property_id', propertyId).not('retired_at', 'is', null);
    if (receiptError) throw receiptError;
  } catch {
    console.error('Could not purge retired media for property', propertyId);
  }
}
