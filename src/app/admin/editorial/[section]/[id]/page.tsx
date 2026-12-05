import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EditorialEditor, EditorialTransition } from '@/components/editorial/editor';
import { editorialHref, editorialSections, isSection, ownerEditorialHref } from '@/lib/editorial/model';
import { ownerEditorial } from '@/lib/editorial/repository';

const notices = { created: 'Draft created.', saved: 'Draft saved.', published: 'Article published.', unpublished: 'Article unpublished.', archived: 'Article archived.' };

export default async function EditEditorial({ params, searchParams }: {
  params: Promise<{ section: string; id: string }>; searchParams: Promise<{ notice?: string }>;
}) {
  const { section, id } = await params;
  if (!isSection(section)) notFound();
  const { item, images, authors } = await ownerEditorial(section, id);
  if (!item) notFound();
  const { notice } = await searchParams;
  return <div className="admin-workspace">
    <Link className="text-link" href={ownerEditorialHref(section)}>Back to {editorialSections[section].label}</Link>
    <header className="admin-heading"><p className="eyebrow">{item.status}</p><h1>{item.draft.title}</h1>
      {item.status === 'published' && <Link className="text-link" href={editorialHref(section, item.slug)}>View published article</Link>}
    </header>
    {notice && Object.hasOwn(notices, notice) && <p className="admin-notice" role="status">{notices[notice as keyof typeof notices]}</p>}
    <EditorialEditor key={item.id + '-' + item.revision} section={section} item={item} initialImages={images} authors={authors} />
    {item.status !== 'archived' && <section className="admin-card"><h2>Publication status</h2>
      <div className="admin-status-actions">
        {item.status === 'published' && <EditorialTransition section={section} item={item} action="unpublished" />}
        <EditorialTransition section={section} item={item} action="archived" />
      </div>
    </section>}
  </div>;
}
