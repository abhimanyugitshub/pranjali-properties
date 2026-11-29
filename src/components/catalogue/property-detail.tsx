import Link from 'next/link';
import { FileText, Mail, MapPin, Phone } from 'lucide-react';
import { business } from '@/lib/site';
import { categories, categoryPath } from '@/lib/catalogue/criteria';
import { possessionOptions, propertyKinds, type PropertyDetail, type PropertyFile, type PropertySummary } from '@/lib/catalogue/model';
import { areaLabel, possessionDateLabel, priceLabel, safeMediaHref, transactionLabel } from '@/lib/catalogue/presentation';
import { PropertyCard } from './property-card';
import { PropertyGallery } from './property-gallery';

function validDocuments(documents?: readonly PropertyFile[]) {
  return documents?.flatMap((document) => {
    const href = safeMediaHref(document.href);
    return href ? [{ ...document, href }] : [];
  }) ?? [];
}

function PropertyDocuments({ title, documents }: { title: string; documents: readonly PropertyFile[] }) {
  return (
    <section className="property-section">
      <h2>{title}</h2>
      <ul className="document-list">
        {documents.map(({ href, label, format }) => (
          <li key={`${href}-${label}`}><a href={href}><FileText size={19} aria-hidden="true" /><span>{label}</span><small>{format}</small></a></li>
        ))}
      </ul>
    </section>
  );
}

export function PropertyDetailView({ property, related }: { property: PropertyDetail; related: readonly PropertySummary[] }) {
  const { title, type, transaction, neighbourhood, locality, city, cover, price, configurations, possession, description, amenities, address, locationLabel, reraNumber } = property;
  const kind = propertyKinds.find((item) => item.value === property.kind)?.label;
  const status = possessionOptions.find((item) => item.value === possession?.status)?.label;
  const date = possessionDateLabel(possession?.date);
  const generalLocation = [neighbourhood, locality, city].filter(Boolean).join(', ');
  const mapLocation = address ?? locationLabel;
  const map = mapLocation ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mapLocation}, ${generalLocation}`)}` : undefined;
  const floorPlans = validDocuments(property.floorPlans);
  const brochures = validDocuments(property.brochures);
  const documents = validDocuments(property.documents);
  const seen = new Set<string>();
  const photos = (cover ? [cover, ...(property.gallery ?? [])] : property.gallery ?? []).flatMap((photo) => {
    const src = safeMediaHref(photo.src);
    if (!src || seen.has(src)) return [];
    seen.add(src);
    return [{ ...photo, src }];
  });

  return (
    <article className="shell section property-detail" aria-labelledby="property-title">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/properties">All properties</Link><span aria-hidden="true">/</span>
        <Link href={categoryPath(type)}>{categories[type].label}</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span>
      </nav>
      <header className="property-heading">
        <p className="eyebrow">{[kind, transactionLabel[transaction]].filter(Boolean).join(' · ')}</p>
        <h1 id="property-title">{title}</h1>
        <p className="listing-location"><MapPin size={18} aria-hidden="true" />{generalLocation}</p>
      </header>
      <div className="property-layout">
        {photos.length > 0 && <PropertyGallery key={property.slug} photos={photos} />}
        <aside className="property-enquiry" aria-labelledby="property-contact">
          {price && <><p className="eyebrow">Asking price</p><p className="property-price">{priceLabel(price)}</p></>}
          <h2 id="property-contact">Enquire about this property</h2>
          <a className="button button-dark" href={business.phoneHref}><Phone size={17} aria-hidden="true" /> Call Pranjali Properties</a>
          <a className="button button-outline" href={`mailto:${business.email}?subject=${encodeURIComponent(`Property enquiry: ${title}`)}`}><Mail size={17} aria-hidden="true" /> Email an enquiry</a>
        </aside>
        <div className="property-content">
          {description && <section className="property-section"><h2>About the property</h2><p className="property-description">{description}</p></section>}
          {configurations.length > 0 && (
            <section className="property-section">
              <h2>Configurations</h2>
              <div className="configuration-grid">
                {configurations.map((configuration, index) => (
                  <div className="configuration" key={`${configuration.label}-${index}`}>
                    <h3>{configuration.label}</h3>
                    <dl>
                      {configuration.bhk !== undefined && <div><dt>Bedrooms</dt><dd>{configuration.bhk === 0 ? 'Studio' : `${configuration.bhk} BHK`}</dd></div>}
                      {configuration.carpetSqFt !== undefined && <div><dt>Carpet area</dt><dd>{areaLabel(configuration.carpetSqFt)}</dd></div>}
                      {configuration.builtUpSqFt !== undefined && <div><dt>Built-up area</dt><dd>{areaLabel(configuration.builtUpSqFt)}</dd></div>}
                      {configuration.plotSqFt !== undefined && <div><dt>Plot area</dt><dd>{areaLabel(configuration.plotSqFt)}</dd></div>}
                      {configuration.bathrooms !== undefined && <div><dt>Bathrooms</dt><dd>{configuration.bathrooms}</dd></div>}
                      {configuration.parking !== undefined && <div><dt>Parking spaces</dt><dd>{configuration.parking}</dd></div>}
                      {configuration.price && <div><dt>Asking price</dt><dd>{priceLabel(configuration.price)}</dd></div>}
                    </dl>
                  </div>
                ))}
              </div>
            </section>
          )}
          {Boolean(amenities?.length) && <section className="property-section"><h2>Amenities</h2><ul className="amenity-list">{amenities?.map((amenity) => <li key={amenity}>{amenity}</li>)}</ul></section>}
          {floorPlans.length > 0 && <PropertyDocuments title="Floor plans" documents={floorPlans} />}
          {brochures.length > 0 && <PropertyDocuments title="Brochures" documents={brochures} />}
          {documents.length > 0 && <PropertyDocuments title="Documents" documents={documents} />}
          {(status || date || reraNumber) && (
            <section className="property-section">
              <h2>Project details</h2>
              <dl className="project-facts">
                {status && <div><dt>Possession status</dt><dd>{status}</dd></div>}
                {date && <div><dt>Possession date</dt><dd>{date}</dd></div>}
                {reraNumber && <div><dt>RERA registration</dt><dd>{reraNumber}</dd></div>}
              </dl>
            </section>
          )}
          <section className="property-section">
            <h2>Location</h2><p>{address ?? locationLabel ?? generalLocation}</p>
            {address && locationLabel && <p>{locationLabel}</p>}
            {map && <a href={map} className="text-link">View on map</a>}
          </section>
        </div>
      </div>
      {related.length > 0 && <section className="related-listings" aria-labelledby="related-title"><h2 id="related-title">Related properties</h2><div className="listing-grid">{related.map((item) => <PropertyCard key={item.slug} property={item} />)}</div></section>}
    </article>
  );
}
