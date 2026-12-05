import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EditorialArticle } from '@/components/editorial/article';
import { EditorialTransition } from '@/components/editorial/editor';
import { isSection, ownerEditorialHref } from '@/lib/editorial/model';
import { ownerEditorial, relatedProperty } from '@/lib/editorial/repository';

export default async function PreviewEditorial({ params }: { params: Promise<{ section: string; id: string }> }) {
  const { section, id } = await params;
  if (!isSection(section)) notFound();
  const { item } = await ownerEditorial(section, id);
  if (!item) notFound();
  const property = await relatedProperty(item.draft.property);
  return <div className="admin-workspace">
    <Link className="text-link" href={ownerEditorialHref(section, id)}>Back to draft</Link>
    <section className="admin-card"><h2>Private article preview</h2><p>This page shows the latest saved draft.</p>
      {item.status !== 'archived' && <a href="#editorial-publish" className="text-link">Go to publication review</a>}
    </section>
    <EditorialArticle section={section} entry={{ slug: item.slug, publishedAt: '', data: item.draft }} preview property={property} />
    {item.status !== 'archived' && <section className="admin-card" id="editorial-publish"><h2>Publish this article</h2>
      <EditorialTransition section={section} item={item} action="published" />
    </section>}
  </div>;
}
