import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { editorialDate, editorialHref, editorialImageId, editorialSections, imagePrefix, readingTime, safeEditorialLink,
  type Entry, type Node, type Section } from '@/lib/editorial/model';

const mediaPath = (id: string, preview: boolean) => preview ? '/admin/editorial/images/' + id : imagePrefix + id;

function documentNode(node: Node, preview: boolean, key: number): ReactNode {
  if (node.type === 'text') {
    return (node.marks ?? []).reduce<ReactNode>((value, mark) => {
      if (mark.type === 'bold') return <strong>{value}</strong>;
      if (mark.type === 'italic') return <em>{value}</em>;
      const href = mark.type === 'link' && safeEditorialLink(mark.attrs?.href);
      return href ? <a href={href} rel="noopener noreferrer">{value}</a> : value;
    }, node.text);
  }
  if (node.type === 'image') {
    const id = editorialImageId(node.attrs?.src);
    if (!id) return null;
    const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt : '';
    const caption = typeof node.attrs?.title === 'string' ? node.attrs.title : '';
    return <figure key={key}><div className="editorial-inline-image">
      <Image src={mediaPath(id, preview)} alt={alt} fill unoptimized sizes="(max-width: 760px) 100vw, 740px" />
    </div>{caption && <figcaption>{caption}</figcaption>}</figure>;
  }
  const tags = { paragraph: 'p', blockquote: 'blockquote', bulletList: 'ul', orderedList: 'ol', listItem: 'li' } as const;
  if (node.type === 'hardBreak') return <br key={key} />;
  const Tag = node.type === 'heading' ? (node.attrs?.level === 3 ? 'h3' : 'h2') : tags[node.type as keyof typeof tags];
  if (!Tag) return null;
  return <Tag key={key}>{node.content?.map((child, index) =>
    child.type === 'text' ? <span key={index}>{documentNode(child, preview, index)}</span> : documentNode(child, preview, index))}</Tag>;
}

export function EditorialCard({ item, section, lead = false }: { item: Entry; section: Section; lead?: boolean }) {
  return <article className={lead ? 'editorial-card editorial-lead' : 'editorial-card'}>
    <Link href={editorialHref(section, item.slug)} aria-label={'Read ' + item.data.title}>
      {item.data.cover && <div className="editorial-card-image"><Image src={mediaPath(item.data.cover, false)} alt={item.data.coverAlt ?? ''}
        fill unoptimized sizes={lead ? '(max-width: 760px) 100vw, 550px' : '(max-width: 620px) 100vw, 370px'} /></div>}
      <div className="editorial-card-copy">
        <time dateTime={item.publishedAt}>{editorialDate(item.publishedAt)}</time>
        <h2>{item.data.title}</h2>
        <p>{item.data.excerpt}</p>
        <span className="text-link">Read {editorialSections[section].singular}</span>
      </div>
    </Link>
  </article>;
}

export function EditorialArticle({ entry, section, preview = false, related = [], property }: {
  entry: Entry; section: Section; preview?: boolean; related?: Entry[]; property?: { title: string; slug: string } | null;
}) {
  const { data } = entry;
  const source = safeEditorialLink(data.source);
  return <div className="shell section editorial-detail">
    <article>
      <header className="editorial-article-head">
        <Link href={editorialHref(section)} className="text-link">{editorialSections[section].label}</Link>
        <h1>{data.title}</h1>
        {data.excerpt && <p className="editorial-deck">{data.excerpt}</p>}
        <div className="editorial-meta">
          {data.byline && <span>{section === 'blogs' ? 'By ' : ''}{data.byline}</span>}
          {!preview && <time dateTime={entry.publishedAt}>{editorialDate(entry.publishedAt)}</time>}
          {section === 'blogs' && <span>{readingTime(data.body)} min read</span>}
        </div>
      </header>
      {data.cover && <div className="editorial-cover"><Image src={mediaPath(data.cover, preview)} alt={data.coverAlt ?? ''}
        fill unoptimized sizes="(max-width: 760px) 100vw, 1120px" loading="eager" /></div>}
      <div className="editorial-prose">
        {data.body?.content?.map((node, index) => documentNode(node, preview, index))}
        {source && section === 'news' && <p><a href={source} rel="noopener noreferrer">Read the original source</a></p>}
        {property && <aside className="editorial-property"><p>Related property</p>
          <Link className="text-link" href={'/properties/' + property.slug}>{property.title}</Link></aside>}
        {Boolean(data.tags?.length) && <ul className="editorial-tags" aria-label="Article topics">
          {data.tags?.map((tag, index) => <li key={index}><Link href={editorialHref(section) + '?tag=' + encodeURIComponent(tag)}>{tag}</Link></li>)}
        </ul>}
      </div>
    </article>
    {related.length > 0 && <section className="editorial-related" aria-label="Related articles"><h2>Related {section === 'news' ? 'news' : 'posts'}</h2>
      <div className="editorial-grid">{related.map((item) => <EditorialCard item={item} section={section} key={item.slug} />)}</div></section>}
  </div>;
}
