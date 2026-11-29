import { ChevronDown, Search } from 'lucide-react';
import { propertyTypes, transactions } from '@/lib/site';

export function PropertySearch({ q = '', type = '', transaction = '' }) {
  return (
    <form className="property-search" action="/properties" method="get" aria-label="Find properties">
      <div className="search-field">
        <label htmlFor="search-query">Search location or name</label>
        <input id="search-query" name="q" type="search" placeholder="e.g. Hadapsar" defaultValue={q} maxLength={120} />
      </div>
      <div className="search-field">
        <label htmlFor="search-property-type">Property type</label>
        <span className="select-wrap">
          <select id="search-property-type" name="type" defaultValue={type}>
            <option value="">All types</option>
            {propertyTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <ChevronDown aria-hidden="true" size={16} />
        </span>
      </div>
      <div className="search-field">
        <label htmlFor="search-transaction">Looking to</label>
        <span className="select-wrap">
          <select id="search-transaction" name="transaction" defaultValue={transaction}>
            <option value="">Any transaction</option>
            {transactions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <ChevronDown aria-hidden="true" size={16} />
        </span>
      </div>
      <button className="button button-dark" type="submit"><Search size={18} aria-hidden="true" /> Search properties</button>
    </form>
  );
}
