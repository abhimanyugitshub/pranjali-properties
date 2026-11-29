import type { PropertyDetail } from '@/lib/catalogue/model';

type FixtureProperty = PropertyDetail & { publishedAt: string };

const locality = 'Fixture locality A';
const city = 'Fixture city';
const headline: FixtureProperty = {
  slug: 'fixture-detailed-property',
  title: 'Fixture detailed property',
  type: 'residential',
  transaction: 'sale',
  kind: 'apartment',
  locality,
  city,
  publishedAt: '2025-03-12T12:00:00Z',
  price: { minPaise: 20_000_000, maxPaise: 24_000_000 },
  configurations: [
    { label: 'Fixture two bedroom', bhk: 2, carpetSqFt: 760, builtUpSqFt: 900, bathrooms: 2, parking: 0 },
    { label: 'Fixture three bedroom', bhk: 3, carpetSqFt: 1010, bathrooms: 2, parking: 1 },
  ],
  possession: { status: 'ready', date: '2025-05-01' },
  cover: { src: '/images/pune-architecture.webp', alt: 'Fixture cover illustration', caption: 'Illustration used for this test fixture' },
  gallery: [
    { src: '/images/residential-interior.webp', alt: 'Fixture interior illustration' },
    { src: '/images/pune-architecture.webp', alt: 'Fixture duplicate to verify deduplication' },
    { src: '/images/commercial-exterior.webp', alt: 'Fixture exterior illustration' },
  ],
  description: 'Synthetic record for verifying the detail template.',
  floorPlans: [{ href: '/fixture-document.pdf', label: 'Fixture floor plan', format: 'PDF' }],
  brochures: [{ href: '/fixture-document.pdf', label: 'Fixture brochure', format: 'PDF' }],
  amenities: ['Fixture amenity'],
  address: 'Fixture address',
};

const comparable: FixtureProperty[] = Array.from({ length: 11 }, (_, index) => ({
  slug: `fixture-residential-${index + 1}`,
  title: `Fixture residential ${String(index + 1).padStart(2, '0')}`,
  type: 'residential',
  transaction: 'sale',
  kind: 'apartment',
  locality,
  city,
  publishedAt: '2025-01-01T00:00:00Z',
  price: { minPaise: 10_000_000 + index * 500_000 },
  configurations: [{ label: 'Fixture configuration', bhk: 2, carpetSqFt: 700 + index * 10 }],
  possession: { status: 'ready' },
}));

export const fixtureProperties: readonly FixtureProperty[] = [headline, ...comparable, {
  slug: 'fixture-commercial-lease',
  title: 'Fixture commercial lease',
  type: 'commercial',
  transaction: 'lease',
  kind: 'office',
  locality: 'Fixture locality B',
  city,
  publishedAt: '2025-02-01T00:00:00Z',
  price: { minPaise: 5_000_000, period: 'month' },
  configurations: [],
}, {
  slug: 'fixture-residential-rent',
  title: 'Fixture residential rent',
  type: 'residential',
  transaction: 'rent',
  kind: 'apartment',
  locality: 'Fixture locality C',
  city,
  publishedAt: '2025-02-01T00:00:00Z',
  configurations: [],
}];
