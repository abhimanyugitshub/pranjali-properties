import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EditorialArticle } from '@/components/editorial/article';
import { business } from '@/lib/site';
import { getAppOrigin } from '@/lib/supabase/config';
import { editorialHref, imagePrefix, isSection } from '@/lib/editorial/model';
import { findEditorial, relatedProperty } from '@/lib/editorial/repository';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ section: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, slug } = await params;
  if (!isSection(section)) notFound();
  const entry = await findEditorial(section, slug);
  if (!entry) notFound();
  const origin = getAppOrigin();
  const canonical = origin && origin + editorialHref(section, slug);
  const title = entry.data.seoTitle || entry.data.title;
  const description = entry.data.seoDescription || entry.data.excerpt;
  const socialImage = entry.data.cover ? { path: imagePrefix + entry.data.cover, alt: entry.data.coverAlt }
    : { path: '/images/pune-architecture.webp', alt: 'Pranjali Properties' };
  return { title, description, alternates: canonical ? { canonical } : undefined,
    openGraph: { type: 'article', title, description, url: canonical || undefined, siteName: business.name,
      publishedTime: entry.publishedAt, modifiedTime: entry.modifiedAt, tags: entry.data.tags,
      images: origin ? [{ url: origin + socialImage.path, alt: socialImage.alt }] : undefined },
  };
}

export default async function EditorialDetail({ params }: Props) {
  const { section, slug } = await params;
  if (!isSection(section)) notFound();
  const entry = await findEditorial(section, slug);
  if (!entry) notFound();
  const origin = getAppOrigin();
  const property = await relatedProperty(entry.data.property);
  const structured = {
    '@context': 'https://schema.org', '@type': section === 'news' ? 'NewsArticle' : 'BlogPosting',
    headline: entry.data.title, description: entry.data.excerpt,
    datePublished: entry.publishedAt, dateModified: entry.modifiedAt, inLanguage: 'en-IN',
    author: { '@type': section === 'blogs' || !entry.data.source ? 'Person' : 'Organization', name: entry.data.byline },
    publisher: { '@type': 'Organization', name: business.name },
    mainEntityOfPage: origin ? origin + editorialHref(section, slug) : undefined,
    image: origin && entry.data.cover ? [origin + imagePrefix + entry.data.cover] : undefined,
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, '\\u003c') }} />
    <EditorialArticle entry={entry} section={section} related={entry.related} property={property} />
  </>;
}
