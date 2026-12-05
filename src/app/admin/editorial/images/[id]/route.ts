import { editorialImage } from '@/lib/editorial/images';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return editorialImage((await params).id, true);
}
