import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { propertyTypes, transactions } from '@/lib/site';
import { advancedKeys, areaLimit, bhkOptions, budgetLimit, criteriaEntries } from '@/lib/catalogue/criteria';
import { possessionOptions, propertyKinds, sortOptions, type CatalogueCriteria, type CatalogueScope } from '@/lib/catalogue/model';

type FieldOption = { value: string; label: string };

function SelectField({ name, label, options, value, empty }: {
  name: string;
  label: string;
  options: readonly FieldOption[];
  value?: string | number;
  empty?: string;
}) {
  return (
    <div className="catalogue-field">
      <label htmlFor={`catalogue-${name}`}>{label}</label>
      <div className="select-wrap">
        <select id={`catalogue-${name}`} name={name} defaultValue={value ?? ''}>
          {empty && <option value="">{empty}</option>}
          {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <ChevronDown aria-hidden="true" size={17} />
      </div>
    </div>
  );
}

const numberFields = [
  { name: 'minBudget', label: 'Min. budget (₹)', min: 0, max: budgetLimit },
  { name: 'maxBudget', label: 'Max. budget (₹)', min: 0, max: budgetLimit },
  { name: 'minArea', label: 'Min. carpet area (sq ft)', min: 1, max: areaLimit },
  { name: 'maxArea', label: 'Max. carpet area (sq ft)', min: 1, max: areaLimit },
] as const;

export function ListingFilters({ path, criteria, scope }: { path: string; criteria: CatalogueCriteria; scope: CatalogueScope }) {
  const count = advancedKeys.filter((key) => criteria[key] !== undefined).length;

  return (
    <form className="listing-filters" action={path} method="get" aria-label="Find properties">
      <div className="filter-primary">
        <div className="catalogue-field">
          <label htmlFor="catalogue-query">Search location or name</label>
          <input id="catalogue-query" name="q" type="search" defaultValue={criteria.q} maxLength={120} placeholder="e.g. Hadapsar" />
        </div>
        {!scope.type && <SelectField name="type" label="Property type" options={propertyTypes} value={criteria.type} empty="All types" />}
        {!scope.transaction && <SelectField name="transaction" label="Looking to" options={transactions} value={criteria.transaction} empty="Any transaction" />}
      </div>
      <details className="advanced-filters" open={count > 0 || undefined}>
        <summary><SlidersHorizontal size={17} aria-hidden="true" /> More filters{count > 0 && ` (${count})`}<ChevronDown size={17} aria-hidden="true" /></summary>
        <div className="advanced-fields">
          <SelectField name="kind" label="Configuration" options={propertyKinds} value={criteria.kind} empty="Any configuration" />
          <SelectField name="bhk" label="BHK" options={bhkOptions.map((value) => ({ value, label: value === '0' ? 'Studio' : `${value} BHK` }))} value={criteria.bhk} empty="Any BHK" />
          <SelectField name="possession" label="Possession" options={possessionOptions} value={criteria.possession} empty="Any possession status" />
          {numberFields.map(({ name, label, min, max }) => (
            <div className="catalogue-field" key={name}>
              <label htmlFor={`catalogue-${name}`}>{label}</label>
              <input id={`catalogue-${name}`} name={name} type="number" min={min} max={max} step={1} inputMode="numeric" defaultValue={criteria[name]} />
            </div>
          ))}
        </div>
      </details>
      {criteria.sort !== 'newest' && <input type="hidden" name="sort" value={criteria.sort} />}
      <button className="button button-dark" type="submit"><Search size={17} aria-hidden="true" /> Search properties</button>
    </form>
  );
}

export function ListingSort({ path, criteria, scope }: { path: string; criteria: CatalogueCriteria; scope: CatalogueScope }) {
  const entries = Array.from(criteriaEntries({ ...criteria, sort: 'newest', page: 1 }, scope));
  return (
    <form className="sort-form" action={path} method="get" aria-label="Sort results">
      {entries.map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
      <SelectField name="sort" label="Sort by" options={sortOptions} value={criteria.sort} />
      <button type="submit" className="button button-outline">Apply sort</button>
    </form>
  );
}
