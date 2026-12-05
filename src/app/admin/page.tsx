import Link from 'next/link';
import { requireOwner } from '@/lib/supabase/owner';
import type { Status } from '@/lib/admin/fields';
import { signOutOwner } from './actions';

const statuses: { key: Status; label: string }[] = [
  { key: 'draft', label: 'Drafts' }, { key: 'published', label: 'Published' },
  { key: 'unpublished', label: 'Unpublished' }, { key: 'archived', label: 'Archived' },
];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const client = await requireOwner();
  const { status, page } = await searchParams;
  const selection = statuses.find((item) => item.key === status);
  const rawPage = Number(page ?? 1);
  const currentPage = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 5000 ? rawPage : 1;
  const limit = 20;
  let request = client.from('properties')
    .select('id,title,locality,transaction_type,publication_status,property_working_copies(listing,dirty,updated_at)', { count: 'exact' });
  if (selection) request = request.eq('publication_status', selection.key);
  const { data, error, count } = await request.order('property_working_copies(updated_at)', { ascending: false })
    .order('updated_at', { ascending: false }).order('id').range((currentPage - 1) * limit, currentPage * limit - 1);

  function pageHref(next: number) {
    const query = new URLSearchParams();
    if (selection) query.set('status', selection.key);
    if (next > 1) query.set('page', String(next));
    return query.size ? '/admin?' + query : '/admin';
  }

  return <div className="admin-workspace">
    <header className="admin-heading admin-toolbar">
      <div><p className="eyebrow">Owner dashboard</p><h1>Property listings</h1><p>Manage drafts and the listings customers see.</p></div>
      <div className="admin-actions">
        <Link href="/admin/properties/new" className="button button-dark">Add property</Link>
        <form action={signOutOwner}><button className="button button-outline" type="submit">Sign out</button></form>
      </div>
    </header>
    <nav aria-label="Editorial management" className="admin-actions">
      <Link className="button button-outline" href="/admin/editorial/news">Manage News</Link>
      <Link className="button button-outline" href="/admin/editorial/blogs">Manage Blogs</Link>
    </nav>
    <nav aria-label="Filter listings by status" className="admin-filters">
      <Link href="/admin" aria-current={!selection ? 'page' : undefined}>All listings</Link>
      {statuses.map((item) => <Link href={'/admin?status=' + item.key} key={item.key} aria-current={selection?.key === item.key ? 'page' : undefined}>{item.label}</Link>)}
    </nav>
    {error ? <p className="admin-error" role="alert">Listings could not be loaded. Refresh to try again.</p>
      : data.length === 0 ? <section className="admin-card admin-empty">
        <h2>{selection || currentPage > 1 ? 'No listings on this page' : 'Your first property starts here'}</h2>
        <p>{selection || currentPage > 1 ? 'Choose another status or go back to all listings.' : 'Add a property to create a private draft. You can review it before it goes live.'}</p>
        <Link className="button button-outline" href={selection || currentPage > 1 ? '/admin' : '/admin/properties/new'}>
          {selection || currentPage > 1 ? 'See all listings' : 'Add your first property'}
        </Link>
      </section> : <ul className="admin-list">{data.map((listing) => {
        const relation = listing.property_working_copies;
        const working = Array.isArray(relation) ? relation[0] : relation;
        const draft = working?.listing as { title?: string; locality?: string; transaction_type?: string } | undefined;
        return <li key={listing.id} className="admin-card admin-list-row">
          <div><h2><Link href={'/admin/properties/' + listing.id + '/edit'}>{draft?.title ?? listing.title}</Link></h2>
            <p>{draft?.locality ?? listing.locality} · {draft?.transaction_type ?? listing.transaction_type}</p></div>
          <div className="admin-list-meta"><span className="admin-badge">{listing.publication_status}</span>
            {working?.dirty && listing.publication_status === 'published' && <span>Draft changes pending</span>}
            <Link className="text-link" href={'/admin/properties/' + listing.id + '/edit'} aria-label={'Open ' + (draft?.title ?? listing.title)}>Open listing</Link>
          </div>
        </li>;
      })}</ul>}
    {!error && ((count ?? 0) > limit || currentPage > 1) && <nav className="admin-actions" aria-label="Listing pages">
      {currentPage > 1 && <Link href={pageHref(currentPage - 1)} className="button button-outline">Previous</Link>}
      <span>Page {currentPage}</span>
      {(count ?? 0) > currentPage * limit && <Link href={pageHref(currentPage + 1)} className="button button-outline">Next</Link>}
    </nav>}
  </div>;
}
