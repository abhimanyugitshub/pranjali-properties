import 'server-only';
import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/supabase/owner';
import { uuidPattern } from '@/lib/supabase/media';
import type { MediaItem, Status, Values, WorkingCopy } from './fields';

export async function readWorkingCopy(id: string) {
  const client = await requireOwner();
  if (!uuidPattern.test(id)) notFound();
  const { data, error } = await client.rpc('admin_working_copy', { p_id: id });
  if (error) throw new Error('The listing could not be loaded.');
  if (!data) notFound();
  const { copy, files, details, slug, status, history } = data as {
    copy: WorkingCopy; files: Omit<MediaItem, 'approved' | 'is_cover'>[]; details: Values; slug: string; status: Status; history: { action: string; created_at: string; mine: boolean }[];
  };
  const byId = new Map(files.map((file) => [file.id, file]));
  const media = copy.media.flatMap((choice) => {
    const file = byId.get(choice.id);
    return file ? [{ ...choice, ...file }] : [];
  });
  return { copy, media, details, slug, status, history };
}

export function actionError(code?: string) {
  if (code === '40001') return 'Another owner saved a newer version. Copy any unsaved text, then reload and review the latest draft.';
  if (code === '42501') return 'Your verified owner session is required. Sign in again and complete MFA.';
  if (code === 'P0002') return 'This listing could not be found.';
  if (code === '22023' || code?.startsWith('23')) return 'The listing or selected files are invalid. Review the saved draft and try again.';
  return 'The change could not be saved. Try again or reload the listing to check its status.';
}
