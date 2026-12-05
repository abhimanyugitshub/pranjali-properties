import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EditorialCard } from '@/components/editorial/article';
import { getAppOrigin } from '@/lib/supabase/config';
import { editorialHref, editorialSections, isSection, pageNumber } from '@/lib/editorial/model';
import { listEditorial } from '@/lib/editorial/repository';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ section: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { section } = await params;
  if (!isSection(section)) notFound();
  const origin = getAppOrigin();
  const search = await searchParams;
  const page = pageNumber(search.page);
  return {
    title: editorialSections[section].label, description: editorialSections[section].description,
    alternates: origin ? { canonical: origin + editorialHref(section) + (page > 1 ? '?page=' + page : '') } : undefined,
    ...(search.q || search.tag ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function EditorialIndex({ params, searchParams }: Props) {
  const { section } = await params;
  if (!isSection(section)) notFound();
  const search = await searchParams;
  const q = typeof search.q === 'string' ? search.q.trim().slice(0, 100) : '';
  const tag = typeof search.tag === 'string' ? search.tag.trim().slice(0, 30) : '';
  const page = pageNumber(search.page);
  const { items, tags, total } = await listEditorial(section, q, tag, page);
  const label = editorialSections[section].label;
  const path = editorialHref(section);
  const lead = !q && !tag && page === 1 ? items[0] : undefined;
  const rest = lead ? items.slice(1) : items;

  function pageLink(next: number) {
    const query = new URLSearchParams();
    if (q) query.set('q', q);
    if (tag) query.set('tag', tag);
    if (next > 1) query.set('page', String(next));
    return query.size ? path + '?' + query : path;
  }

  return <section className="shell section editorial-index" aria-labelledby="editorial-title">
    <header className="editorial-masthead"><h1 id="editorial-title">{label}</h1><p>{editorialSections[section].description}</p></header>
    <form className="editorial-search" action={path} method="get">
      <label>Search {label.toLowerCase()}<input type="search" name="q" defaultValue={q} maxLength={100} placeholder="Search by topic or title" /></label>
      {Boolean(tags.length || tag) && <label>Topic<select name="tag" defaultValue={tag}><option value="">All topics</option>
        {tags.map((name) => <option key={name}>{name}</option>)}
        {tag && !tags.includes(tag) && <option>{tag}</option>}
      </select></label>}
      <button className="button button-dark">Search</button>
      {(q || tag) && <Link href={path} className="text-link">Clear filters</Link>}
    </form>
    {!items.length && <div className="editorial-empty">
      <h2>{q || tag || page > 1 ? 'No matching articles' : section === 'news' ? 'No news articles yet' : 'No blog posts yet'}</h2>
      <p>{q || tag || page > 1 ? 'Try a different search or browse all articles.' : 'Published articles will appear here.'}</p>
    </div>}
    {lead && <EditorialCard section={section} item={lead} lead />}
    {rest.length > 0 && <div className="editorial-grid">{rest.map((item) => <EditorialCard item={item} section={section} key={item.slug} />)}</div>}
    {(page > 1 || total > page * 12) && <nav className="admin-actions" aria-label="Article pages">
      {page > 1 && <Link href={pageLink(page - 1)} className="button button-outline">Previous</Link>}
      <span>Page {page}</span>
      {total > page * 12 && page < 1000 && <Link href={pageLink(page + 1)} className="button button-outline">Next</Link>}
    </nav>}
  </section>;
}
