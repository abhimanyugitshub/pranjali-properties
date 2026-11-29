import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PropertyDetailView } from '@/components/catalogue/property-detail';
import { publicCatalogue } from '@/lib/catalogue/repository';

type PropertyPageProps = { params: Promise<{ slug: string }> };

const findProperty = cache(async (slug: string) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 160) return undefined;
  return publicCatalogue.findBySlug(slug);
});

export async function generateMetadata({ params }: PropertyPageProps): Promise<Metadata> {
  const property = await findProperty((await params).slug);
  if (!property) notFound();
  return { title: property.title, description: property.description?.slice(0, 155) ?? `${property.title} in ${property.locality}, ${property.city}.` };
}

export default async function PropertyPage({ params }: PropertyPageProps) {
  const property = await findProperty((await params).slug);
  if (!property) notFound();
  const related = await publicCatalogue.related(property);
  return <PropertyDetailView property={property} related={related} />;
}
