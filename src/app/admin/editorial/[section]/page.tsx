import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NewEditorial } from '@/components/editorial/editor';
import { editorialDate, editorialSections, isSection, ownerEditorialHref, pageNumber } from '@/lib/editorial/model';
import { ownerEditorial } from '@/lib/editorial/repository';

export default async function ManageEditorial({ params, searchParams }: {
  params: Promise<{ section: string }>; searchParams: Promise<{ page?: string }>;
}) {
  const { section } = await params;
  if (!isSection(section)) notFound();
  const page = pageNumber((await searchParams).page);
  const { items, total } = await ownerEditorial(section, undefined, page);
  const path = ownerEditorialHref(section);
  return <div className="admin-workspace">
    <Link className="text-link" href="/admin">Back to owner dashboard</Link>
    <header className="admin-heading"><h1>Manage {editorialSections[section].label}</h1><p>Create drafts, review content and manage published articles.</p></header>
    <section className="admin-card"><h2>{section === 'news' ? 'New news article' : 'New blog post'}</h2><NewEditorial section={section} /></section>
    {!items.length && <section className="admin-card admin-empty"><h2>No articles on this page</h2><p>Create your first draft using the form above.</p></section>}
    {!!items.length && <ul className="admin-list">{items.map((item) => <li className="admin-card admin-list-row" key={item.id}>
      <div><h2><Link href={ownerEditorialHref(section, item.id)}>{item.title}</Link></h2><p>Updated {editorialDate(item.updated_at)}</p></div>
      <span className="admin-badge">{item.status}</span>
    </li>)}</ul>}
    {(page > 1 || total > page * 25) && <nav className="admin-actions" aria-label="Draft pages">
      {page > 1 && <Link className="button button-outline" href={path + '?page=' + (page - 1)}>Previous</Link>}
      <span>Page {page}</span>
      {total > page * 25 && page < 1000 && <Link className="button button-outline" href={path + '?page=' + (page + 1)}>Next</Link>}
    </nav>}
  </div>;
}
