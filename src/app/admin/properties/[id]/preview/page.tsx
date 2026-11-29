import Link from 'next/link';
import { StatusForm } from '@/components/admin/listing-editor';
import { PropertyDetailView } from '@/components/catalogue/property-detail';
import { readWorkingCopy } from '@/lib/admin/repository';
import type { Values } from '@/lib/admin/fields';
import type { PropertyDetail, PropertyFile, PropertyPrice } from '@/lib/catalogue/model';

function text(value: Values[string]) {
  return typeof value === 'string' ? value : undefined;
}
function number(value: Values[string]) {
  return (typeof value === 'number' || (typeof value === 'string' && value.trim())) && Number.isFinite(Number(value)) ? Number(value) : undefined;
}
function price(values: Values): PropertyPrice | undefined {
  const minPaise = number(values.price_min_paise);
  return minPaise === undefined ? undefined : {
    minPaise, maxPaise: number(values.price_max_paise),
    period: values.price_period === 'month' || values.price_period === 'year' ? values.price_period : undefined,
  };
}

export default async function PreviewListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { copy, media, slug, status } = await readWorkingCopy(id);
  const row = copy.listing;
  const eligible = media.filter((item) => item.approved && item.validated);
  const photo = (item: (typeof eligible)[number]) => ({ src: '/admin/media/' + item.id, alt: item.label });
  const cover = eligible.find((item) => item.kind === 'photo' && item.is_cover);
  const files = (kind: string): PropertyFile[] => eligible.filter((item) => item.kind === kind)
    .map((item) => ({ href: '/admin/media/' + item.id, label: item.label, format: item.mime_type === 'application/pdf' ? 'PDF' : 'Image' }));
  const property: PropertyDetail = {
    slug, title: String(row.title), type: row.property_type as PropertyDetail['type'], transaction: row.transaction_type as PropertyDetail['transaction'],
    kind: row.kind as PropertyDetail['kind'], locality: String(row.locality), city: String(row.city), neighbourhood: text(row.neighbourhood),
    description: text(row.description), reraNumber: text(row.rera_number), amenities: Array.isArray(row.amenities) ? row.amenities : [],
    address: text(row.public_address), locationLabel: text(row.public_location_label), price: price(row),
    possession: { status: text(row.possession_status) as NonNullable<PropertyDetail['possession']>['status'], date: text(row.possession_date) },
    configurations: copy.configurations.map((c) => ({
      label: String(c.label), bhk: number(c.bhk), bathrooms: number(c.bathrooms), parking: number(c.parking),
      carpetSqFt: number(c.carpet_sq_ft), builtUpSqFt: number(c.built_up_sq_ft), plotSqFt: number(c.plot_sq_ft), price: price(c),
    })),
    cover: cover ? photo(cover) : undefined, gallery: eligible.filter((item) => item.kind === 'photo').map(photo),
    floorPlans: files('floor-plan'), brochures: files('brochure'), documents: files('document'),
  };
  return <div className="admin-workspace">
    <Link href={'/admin/properties/' + id + '/edit'} className="text-link">Back to edit</Link>
    <section className="admin-card admin-preview"><h2>Private preview</h2>
      <p>This is the saved draft as customers would see it. Only approved media appears here.</p>
      {status !== 'archived' && <a className="text-link" href="#publish-review">Go to publication review</a>}
    </section>
    <PropertyDetailView property={property} related={[]} />
    {status !== 'archived' && <section className="admin-card" id="publish-review">
      <h2>Publish this version</h2>
      <p>{status === 'published' ? 'Publishing replaces the current live version with this draft.' : 'Publishing makes this listing visible to customers.'}</p>
      <StatusForm id={id} revision={copy.revision} action="published" label={status === 'published' ? 'Publish changes' : 'Publish listing'}
        location={Boolean(property.address || property.locationLabel)} />
    </section>}
  </div>;
}
