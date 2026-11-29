import type { Metadata } from 'next';
import { CatalogueView } from '@/components/catalogue/catalogue-view';
import type { SearchParams } from '@/lib/catalogue/criteria';

export const metadata: Metadata = {
  title: 'Browse properties in Pune',
  description: 'Explore residential and commercial property options in Pune by location and transaction type.',
  robots: { index: false, follow: true },
};

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <CatalogueView params={await searchParams} />;
}
