import Image from 'next/image';
import Link from 'next/link';
import { Building2, MapPin } from 'lucide-react';
import { possessionOptions, propertyKinds, type PropertySummary } from '@/lib/catalogue/model';
import { areaLabel, isDirectPhoto, priceLabel, safeMediaHref, transactionLabel } from '@/lib/catalogue/presentation';

export function PropertyCard({ property, lead = false }: { property: PropertySummary; lead?: boolean }) {
  const { cover, price, type, transaction, locality, city, title, slug, configurations } = property;
  const coverSrc = safeMediaHref(cover?.src);
  const kind = propertyKinds.find((item) => item.value === property.kind)?.label ?? (type === 'residential' ? 'Residential' : 'Commercial');
  const possession = possessionOptions.find((item) => item.value === property.possession?.status)?.label;
  const areas = configurations.flatMap(({ carpetSqFt }) => carpetSqFt === undefined ? [] : [carpetSqFt]);
  const minArea = Math.min(...areas);
  const maxArea = Math.max(...areas);
  const area = areas.length ? (maxArea === minArea ? areaLabel(minArea) : `${minArea.toLocaleString('en-IN')}–${areaLabel(maxArea)}`) : undefined;
  const bhk = [...new Set(configurations.flatMap((item) => item.bhk === undefined ? [] : [item.bhk]))].sort((a, b) => a - b);
  const bedrooms = bhk.length ? bhk.map((value) => value === 0 ? 'Studio' : `${value} BHK`).join(' / ') : undefined;

  return (
    <article className="listing-card">
      <Link href={`/properties/${encodeURIComponent(slug)}`} className="listing-card-link" aria-label={`View ${title}`}>
        <div className="listing-card-media">
          {coverSrc ? <Image src={coverSrc} alt="" fill sizes="(max-width: 630px) 100vw, (max-width: 1020px) 50vw, 33vw" loading={lead ? 'eager' : 'lazy'} unoptimized={isDirectPhoto(coverSrc)} /> : <Building2 aria-hidden="true" size={35} />}
          <span>{transactionLabel[transaction]}</span>
        </div>
        <div className="listing-card-body">
          <p className="eyebrow">{kind}</p>
          <h3>{title}</h3>
          <p className="listing-location"><MapPin size={16} aria-hidden="true" />{locality}, {city}</p>
          {(bedrooms || area || possession) && <p className="listing-facts">{[bedrooms, area, possession].filter(Boolean).join(' · ')}</p>}
          {price && <p className="listing-price">{priceLabel(price)}</p>}
          <span className="listing-card-action">View property</span>
        </div>
      </Link>
    </article>
  );
}
