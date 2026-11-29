import { propertyTypes, transactions } from '@/lib/site';

export type PropertyType = (typeof propertyTypes)[number]['value'];
export type Transaction = (typeof transactions)[number]['value'];

export const propertyKinds = [
  { value: 'apartment', label: 'Apartment' }, { value: 'villa', label: 'Villa' },
  { value: 'office', label: 'Office' }, { value: 'retail', label: 'Retail space' },
  { value: 'warehouse', label: 'Warehouse' },
] as const;

export const possessionOptions = [
  { value: 'ready', label: 'Ready to move' },
  { value: 'under-construction', label: 'Under construction' },
  { value: 'upcoming', label: 'Upcoming' },
] as const;

export const sortOptions = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price low to high' },
  { value: 'price-desc', label: 'Price high to low' },
] as const;

type PropertyKind = (typeof propertyKinds)[number]['value'];
type Possession = (typeof possessionOptions)[number]['value'];
type Sort = (typeof sortOptions)[number]['value'];

export type CatalogueScope = { type?: PropertyType; transaction?: Transaction };
export type CatalogueCriteria = CatalogueScope & {
  q?: string;
  kind?: PropertyKind;
  possession?: Possession;
  bhk?: number;
  minBudget?: number;
  maxBudget?: number;
  minArea?: number;
  maxArea?: number;
  sort: Sort;
  page: number;
};

export type PropertyPhoto = { src: string; alt: string; caption?: string };
export type PropertyFile = { href: string; label: string; format: 'PDF' | 'Image' };
export type PropertyPrice = { minPaise: number; maxPaise?: number; period?: 'month' | 'year' };
export type PropertyConfiguration = {
  label: string;
  bhk?: number;
  carpetSqFt?: number;
  builtUpSqFt?: number;
  plotSqFt?: number;
  bathrooms?: number;
  parking?: number;
  price?: PropertyPrice;
};

export type PropertySummary = {
  slug: string;
  title: string;
  type: PropertyType;
  transaction: Transaction;
  category?: 'individual' | 'resale' | 'new-project';
  kind?: PropertyKind;
  locality: string;
  city: string;
  neighbourhood?: string;
  cover?: PropertyPhoto;
  price?: PropertyPrice;
  configurations: readonly PropertyConfiguration[];
  possession?: { status?: Possession; date?: string };
};

export type PropertyDetail = PropertySummary & {
  description?: string;
  gallery?: readonly PropertyPhoto[];
  floorPlans?: readonly PropertyFile[];
  brochures?: readonly PropertyFile[];
  documents?: readonly PropertyFile[];
  amenities?: readonly string[];
  address?: string;
  locationLabel?: string;
  reraNumber?: string;
};

export type CataloguePage = {
  items: readonly PropertySummary[];
  total: number;
  scopeTotal: number;
  page: number;
  pageCount: number;
};

export interface CatalogueRepository {
  search(criteria: CatalogueCriteria, scope?: CatalogueScope): Promise<CataloguePage>;
  featured(): Promise<readonly PropertySummary[]>;
  findBySlug(slug: string): Promise<PropertyDetail | undefined>;
  related(property: PropertySummary): Promise<readonly PropertySummary[]>;
}
