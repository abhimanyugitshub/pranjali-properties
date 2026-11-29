import Link from 'next/link';
import { ListingEditor } from '@/components/admin/listing-editor';
import { readWorkingCopy } from '@/lib/admin/repository';

const activityTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

const notices: Record<string, string> = {
  created: 'Draft created. You can add more details below.',
  saved: 'Draft saved. Review it to see what customers will see.',
  published: 'Published. The reviewed version is now live.',
  unpublished: 'Unpublished. Customers can no longer see this listing.',
  archived: 'Archived. The listing is hidden and closed to editing.',
  uploaded: 'File uploaded privately. Approve it in the draft if customers should see it.',
};

export default async function EditListingPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const { copy, details, media, slug, status, history } = await readWorkingCopy(id);
  return <div className="admin-workspace">
    <Link href="/admin" className="text-link">Back to listings</Link>
    <header className="admin-heading"><p className="eyebrow">{status}</p><h1>{String(copy.listing.title)}</h1>
      {status === 'published' && <p>{copy.dirty ? 'Draft changes are pending. Customers still see the previously published version.' : 'The saved draft matches the live listing.'} <Link className="text-link" href={'/properties/' + slug}>View live listing</Link></p>}
    </header>
    {notice && Object.hasOwn(notices, notice) && <p className="admin-notice" role="status">{notices[notice]}</p>}
    <ListingEditor key={id + '-' + copy.revision} id={id} copy={copy} details={details} initialMedia={media} status={status} />
    {history.length > 0 && <details className="admin-card">
      <summary>Recent activity</summary>
      <ol className="admin-activity">{history.map((entry, index) => <li key={entry.created_at + '-' + index}>
        <strong>{entry.action[0].toUpperCase() + entry.action.slice(1)}</strong>
        <span>{entry.mine ? 'You' : 'Other owner'} · <time dateTime={entry.created_at}>{activityTime.format(new Date(entry.created_at))}</time></span>
      </li>)}</ol>
    </details>}
  </div>;
}
