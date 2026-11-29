import type { CatalogueCriteria, CatalogueRepository, CatalogueScope, PropertyDetail, PropertySummary } from './model';

const pageSize = 9;
type FixtureListing = PropertyDetail & { publishedAt: string };

const inScope = (property: PropertySummary, scope: CatalogueScope) =>
  (!scope.type || property.type === scope.type) && (!scope.transaction || property.transaction === scope.transaction);

const normalise = (text: string) => text.toLocaleLowerCase('en-IN').normalize('NFKC');

function matches(property: PropertyDetail, criteria: CatalogueCriteria, terms: readonly string[]) {
  if (!inScope(property, criteria)) return false;
  if (criteria.kind && property.kind !== criteria.kind) return false;
  if (criteria.possession && property.possession?.status !== criteria.possession) return false;

  const searchable = normalise(`${property.title} ${property.neighbourhood ?? ''} ${property.locality} ${property.city}`);
  if (!terms.every((term) => searchable.includes(term))) return false;

  if (criteria.minBudget !== undefined || criteria.maxBudget !== undefined) {
    const prices = property.price ? [property.price] : property.configurations.flatMap(({ price }) => price ?? []);
    if (!prices.some((price) => (
      (criteria.minBudget === undefined || (price.maxPaise ?? price.minPaise) >= criteria.minBudget * 100) &&
      (criteria.maxBudget === undefined || price.minPaise <= criteria.maxBudget * 100)
    ))) return false;
  }

  const { bhk, minArea, maxArea } = criteria;
  if (bhk === undefined && minArea === undefined && maxArea === undefined) return true;
  return property.configurations.some(({ bhk: bedrooms, carpetSqFt }) => (
    (bhk === undefined || bhk === bedrooms) &&
    (minArea === undefined || (carpetSqFt !== undefined && carpetSqFt >= minArea)) &&
    (maxArea === undefined || (carpetSqFt !== undefined && carpetSqFt <= maxArea))
  ));
}

function askingPrice(property: PropertySummary) {
  if (property.price) return property.price.minPaise;
  const prices = property.configurations.flatMap(({ price }) => price ? [price.minPaise] : []);
  return prices.length ? Math.min(...prices) : undefined;
}

function newestFirst(a: FixtureListing, b: FixtureListing) {
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.slug.localeCompare(b.slug);
}

export function createInMemoryCatalogue(published: readonly FixtureListing[]): CatalogueRepository {
  return {
    async featured() { return []; },
    async search(criteria, scope = {}) {
      const terms = criteria.q ? normalise(criteria.q).split(/\s+/) : [];
      const categoryItems = published.filter((property) => inScope(property, scope));
      const matching = categoryItems.filter((property) => matches(property, criteria, terms));
      matching.sort((a, b) => {
        if (criteria.sort === 'newest') return newestFirst(a, b);
        const first = askingPrice(a);
        const second = askingPrice(b);
        if (first === undefined || second === undefined) {
          return Number(first === undefined) - Number(second === undefined) || newestFirst(a, b);
        }
        const difference = criteria.sort === 'price-asc' ? first - second : second - first;
        return difference || newestFirst(a, b);
      });
      const pageCount = Math.ceil(matching.length / pageSize);
      const page = Math.min(criteria.page, Math.max(1, pageCount));
      const offset = (page - 1) * pageSize;
      return { items: matching.slice(offset, offset + pageSize), total: matching.length, scopeTotal: categoryItems.length, page, pageCount };
    },

    async findBySlug(slug) {
      return published.find((property) => property.slug === slug);
    },

    async related(property) {
      const score = (candidate: PropertySummary) => Number(candidate.locality === property.locality) * 2 + Number(candidate.transaction === property.transaction);
      return published.filter((item) => item.slug !== property.slug && item.type === property.type)
        .sort((a, b) => score(b) - score(a) || newestFirst(a, b)).slice(0, 3);
    },
  };
}
