import 'server-only';
import { publicSupabase } from '@/lib/supabase/clients';
import type { CatalogueCriteria, CataloguePage, CatalogueRepository, CatalogueScope, PropertyDetail, PropertySummary } from './model';

const empty: CataloguePage = { items: [], total: 0, scopeTotal: 0, page: 1, pageCount: 0 };

function unwrap<T>(result: { data: unknown; error: { code?: string } | null }, operation: string): T {
  if (result.error) {
    console.error('Supabase catalogue request failed', { operation, code: result.error.code });
    throw new Error('The property catalogue is temporarily unavailable.');
  }
  return result.data as T;
}

async function search(criteria: CatalogueCriteria, scope: CatalogueScope = {}, featured = false) {
  const client = publicSupabase();
  if (!client) return empty;
  const result = await client.rpc('catalogue_search', {
    p_q: criteria.q, p_type: criteria.type, p_transaction: criteria.transaction,
    p_kind: criteria.kind, p_possession: criteria.possession, p_bhk: criteria.bhk,
    p_min_paise: criteria.minBudget === undefined ? undefined : criteria.minBudget * 100,
    p_max_paise: criteria.maxBudget === undefined ? undefined : criteria.maxBudget * 100,
    p_min_area: criteria.minArea, p_max_area: criteria.maxArea, p_sort: criteria.sort, p_page: criteria.page,
    p_scope_type: scope.type, p_scope_transaction: scope.transaction, p_featured: featured,
  });
  return unwrap<CataloguePage>(result, 'search');
}

export const supabaseCatalogue: CatalogueRepository = {
  search,
  async featured() {
    return (await search({ sort: 'newest', page: 1 }, {}, true)).items.slice(0, 3);
  },
  async findBySlug(slug) {
    const client = publicSupabase();
    if (!client) return undefined;
    return unwrap<PropertyDetail | null>(await client.rpc('catalogue_detail', { p_slug: slug }), 'detail') ?? undefined;
  },
  async related(property) {
    const client = publicSupabase();
    if (!client) return [];
    return unwrap<readonly PropertySummary[]>(await client.rpc('catalogue_related', { p_slug: property.slug }), 'related');
  },
};
