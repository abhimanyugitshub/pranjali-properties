import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { categoryPath, categorySlugs, categories, criteriaEntries, parseCatalogueCriteria, resultsHref, type CategorySlug, type SearchParams } from '@/lib/catalogue/criteria';
import { type CatalogueCriteria, type CataloguePage, type CatalogueScope } from '@/lib/catalogue/model';
import { publicCatalogue } from '@/lib/catalogue/repository';
import { ListingFilters, ListingSort } from './listing-filters';
import { PropertyCard } from './property-card';

function Pagination({ results, path, criteria, scope }: { results: CataloguePage; path: string; criteria: CatalogueCriteria; scope: CatalogueScope }) {
  const { page, pageCount } = results;
  if (pageCount < 2) return null;
  const url = (destination: number) => resultsHref(path, { ...criteria, page: destination }, scope);
  return (
    <nav className="listing-pagination" aria-label="Pagination">
      {page > 1 && <Link className="button button-outline" rel="prev" href={url(page - 1)}>Previous page</Link>}
      <span>Page {page} of {pageCount}</span>
      {page < pageCount && <Link className="button button-outline" rel="next" href={url(page + 1)}>Next page</Link>}
    </nav>
  );
}

export async function CatalogueView({ params, category }: { params: SearchParams; category?: CategorySlug }) {
  const details = category ? categories[category] : undefined;
  const path = category ? categoryPath(category) : '/properties';
  const scope: CatalogueScope = details?.scope ?? {};
  const criteria = parseCatalogueCriteria(params, scope);
  const results = await publicCatalogue.search(criteria, scope);
  if (results.page !== criteria.page) redirect(resultsHref(path, { ...criteria, page: results.page }, scope));

  const resettable = criteriaEntries(criteria, scope).size > 0;
  const inventoryEmpty = results.scopeTotal === 0;
  const navigationCriteria = { ...criteria, type: scope.type ? undefined : criteria.type, transaction: scope.transaction ? undefined : criteria.transaction, page: 1 };

  return (
    <section className="shell section catalogue" aria-labelledby="catalogue-title">
      {category && <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/properties">All properties</Link><span aria-hidden="true">/</span><span aria-current="page">{details?.label}</span></nav>}
      <div className="catalogue-heading">
        <p className="eyebrow">Pune, Maharashtra</p>
        <h1 id="catalogue-title">{details?.title ?? 'Browse properties'}</h1>
        <p className="catalogue-intro">{details?.description ?? 'Find residential and commercial properties for sale, rent or lease in Pune.'}</p>
      </div>
      <nav className="category-nav" aria-label="Property categories">
        <Link href={resultsHref('/properties', navigationCriteria)} aria-current={!category ? 'page' : undefined}>All properties</Link>
        {categorySlugs.map((slug) => <Link key={slug} href={resultsHref(categoryPath(slug), navigationCriteria, categories[slug].scope)} aria-current={category === slug ? 'page' : undefined}>{categories[slug].label}</Link>)}
      </nav>
      <div className="catalogue-content">
        <aside className="catalogue-filters" aria-label="Property filters">
          <ListingFilters key={resultsHref(path, criteria, scope)} path={path} criteria={criteria} scope={scope} />
          {resettable && <Link className="text-link" href={path}>Clear search</Link>}
        </aside>
        <div className="catalogue-results">
          <div className="results-toolbar">
            <p>{results.total} {results.total === 1 ? 'property' : 'properties'}{criteria.q && <> matching <strong>{criteria.q}</strong></>}</p>
            <ListingSort key={resultsHref(path, criteria, scope)} path={path} criteria={criteria} scope={scope} />
          </div>
          {criteria.sort !== 'newest' && results.total > 0 && <p className="sort-note">Order is based on the lowest listed asking amount, in the stated payment period.</p>}
          {results.items.length ? (
            <>
              <div className="listing-grid">{results.items.map((property, index) => <PropertyCard key={property.slug} property={property} lead={index === 0} />)}</div>
              <Pagination results={results} path={path} criteria={criteria} scope={scope} />
            </>
          ) : (
            <div className="catalogue-empty">
              <Building2 size={29} aria-hidden="true" />
              <h2>{inventoryEmpty ? 'No published listings yet' : 'No properties match your search'}</h2>
              <p>{inventoryEmpty ? (details ? `There are no published ${details.title.toLowerCase()} at the moment. Contact us to discuss your requirements.` : 'Contact us to discuss the kind of property you’re looking for in Pune.') : 'Try a different locality or widen your filters.'}</p>
              <div className="empty-actions"><Link className="button button-dark" href="/#contact">Contact us</Link>{category && <Link className="button button-outline" href="/properties">Browse all categories</Link>}</div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
