import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CatalogueView } from '@/components/catalogue/catalogue-view';
import { getCategory, type CategorySlug, type SearchParams } from '@/lib/catalogue/criteria';

type CategoryPageProps = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const category = getCategory((await params).slug);
  if (!category) notFound();
  return { title: `${category.title} in Pune`, description: category.description, robots: { index: false, follow: true } };
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  if (!getCategory(slug)) notFound();
  return <CatalogueView params={await searchParams} category={slug as CategorySlug} />;
}
