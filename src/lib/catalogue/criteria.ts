import { propertyTypes, transactions } from '@/lib/site';
import { possessionOptions, propertyKinds, sortOptions, type CatalogueCriteria, type CatalogueScope } from './model';

export type SearchParams = Record<string, string | string[] | undefined>;

export const categories = {
  residential: { title: 'Residential properties', label: 'Residential', description: 'Explore homes, apartments and villas in Pune.', scope: { type: 'residential' } },
  commercial: { title: 'Commercial properties', label: 'Commercial', description: 'Explore offices, retail space and other business premises in Pune.', scope: { type: 'commercial' } },
  sale: { title: 'Properties for sale', label: 'For sale', description: 'Explore residential and commercial properties for purchase in Pune.', scope: { transaction: 'sale' } },
  rent: { title: 'Properties for rent', label: 'For rent', description: 'Explore homes and business premises for rent in Pune.', scope: { transaction: 'rent' } },
  lease: { title: 'Properties for lease', label: 'For lease', description: 'Explore residential and commercial properties for lease in Pune.', scope: { transaction: 'lease' } },
} as const satisfies Record<string, { title: string; label: string; description: string; scope: CatalogueScope }>;

export type CategorySlug = keyof typeof categories;
export const categorySlugs = Object.keys(categories) as CategorySlug[];
export const categoryPath = (slug: CategorySlug) => `/properties/category/${slug}`;

export function getCategory(slug: string) {
  return Object.hasOwn(categories, slug) ? categories[slug as CategorySlug] : undefined;
}

function valueOf<const T extends string>(options: readonly { value: T }[], input: unknown) {
  return options.find(({ value }) => input === value)?.value;
}

function wholeNumber(input: unknown, min: number, max: number) {
  if (typeof input !== 'string' || !/^\d{1,13}$/.test(input)) return undefined;
  const result = Number(input);
  return result >= min && result <= max ? result : undefined;
}

export const budgetLimit = 1_000_000_000_000;
export const areaLimit = 10_000_000;
export const bhkOptions = ['0', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5', '5.5', '6', '7', '8'] as const;

export function parseCatalogueCriteria(params: SearchParams, scope: CatalogueScope = {}): CatalogueCriteria {
  const minBudget = wholeNumber(params.minBudget, 0, budgetLimit);
  const maxBudget = wholeNumber(params.maxBudget, 0, budgetLimit);
  const minArea = wholeNumber(params.minArea, 1, areaLimit);
  const maxArea = wholeNumber(params.maxArea, 1, areaLimit);
  const hasBudgetRange = minBudget !== undefined && maxBudget !== undefined && minBudget > maxBudget;
  const hasAreaRange = minArea !== undefined && maxArea !== undefined && minArea > maxArea;
  const bhk = bhkOptions.find((value) => value === params.bhk);

  return {
    q: typeof params.q === 'string' ? params.q.trim().slice(0, 120) || undefined : undefined,
    type: scope.type ?? valueOf(propertyTypes, params.type),
    transaction: scope.transaction ?? valueOf(transactions, params.transaction),
    kind: valueOf(propertyKinds, params.kind),
    possession: valueOf(possessionOptions, params.possession),
    bhk: bhk === undefined ? undefined : Number(bhk),
    minBudget: hasBudgetRange ? maxBudget : minBudget,
    maxBudget: hasBudgetRange ? minBudget : maxBudget,
    minArea: hasAreaRange ? maxArea : minArea,
    maxArea: hasAreaRange ? minArea : maxArea,
    sort: valueOf(sortOptions, params.sort) ?? 'newest',
    page: wholeNumber(params.page, 1, Number.MAX_SAFE_INTEGER) ?? 1,
  };
}

export const advancedKeys = ['kind', 'bhk', 'possession', 'minBudget', 'maxBudget', 'minArea', 'maxArea'] as const;

export function criteriaEntries(criteria: CatalogueCriteria, scope: CatalogueScope = {}) {
  const keys = ['q', 'type', 'transaction', ...advancedKeys, 'sort', 'page'] as const;
  const parameters = new URLSearchParams();

  for (const key of keys) {
    const value = criteria[key];
    if (value === undefined || (key === 'type' && scope.type) || (key === 'transaction' && scope.transaction)) continue;
    if ((key === 'page' && value === 1) || (key === 'sort' && value === 'newest')) continue;
    parameters.set(key, String(value));
  }
  return parameters;
}

export function resultsHref(path: string, criteria: CatalogueCriteria, scope: CatalogueScope = {}) {
  const params = criteriaEntries(criteria, scope);
  return params.size ? `${path}?${params}` : path;
}
