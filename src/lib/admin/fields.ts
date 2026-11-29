import { propertyKinds, possessionOptions } from '@/lib/catalogue/model';

type Field = { key: string; label: string; options?: readonly (readonly [string, string])[]; input?: string; required?: boolean; max?: number };
const options = (values: readonly { value: string; label: string }[]) => values.map(({ value, label }) => [value, label] as const);
export const basics: Field[] = [
  { key: 'title', label: 'Property title', required: true, max: 200 },
  { key: 'property_type', label: 'Property type', required: true, options: [['residential','Residential'],['commercial','Commercial']] },
  { key: 'transaction_type', label: 'Listing for', required: true, options: [['sale','Sale'],['rent','Rent'],['lease','Lease']] },
  { key: 'locality', label: 'Locality', required: true, max: 120 },
];
export const listingFields: Field[] = [...basics,
  { key: 'city', label: 'City', required: true, max: 120 },
  { key: 'neighbourhood', label: 'Neighbourhood', max: 120 },
  { key: 'listing_category', label: 'Listing category', required: true, options: [['individual','Individual property'],['resale','Resale'],['new-project','New project']] },
  { key: 'kind', label: 'Property style', options: options(propertyKinds) },
  { key: 'availability', label: 'Availability', required: true, options: [['available','Available'],['under-offer','Under offer'],['unavailable','Unavailable']] },
  { key: 'short_description', label: 'Short description', max: 300 },
  { key: 'description', label: 'Property description', input: 'textarea', max: 8000 },
];
export const priceFields: Field[] = [
  { key: 'price_min_paise', label: 'Asking price (₹)', input: 'price' },
  { key: 'price_max_paise', label: 'Upper end of price range (₹)', input: 'price' },
  { key: 'price_period', label: 'Price period', options: [['month','Per month'],['year','Per year']] },
];
export const detailsFields: Field[] = [
  ...priceFields,
  { key: 'possession_status', label: 'Possession status', options: options(possessionOptions) },
  { key: 'possession_date', label: 'Possession date', input: 'date' },
  { key: 'rera_number', label: 'RERA registration number', max: 120 },
  { key: 'amenities', label: 'Amenities, one per line', input: 'lines', max: 4000 },
  { key: 'featured', label: 'Feature this listing when published', input: 'check' },
];
export const publicLocationFields: Field[] = [
  { key: 'public_address', label: 'Exact address to show publicly', max: 500 },
  { key: 'public_location_label', label: 'Map search label to show publicly', max: 200 },
];
export const privateFields: Field[] = [
  { key: 'street_address', label: 'Private street address', max: 500 },
  { key: 'latitude', label: 'Private latitude', input: 'decimal' },
  { key: 'longitude', label: 'Private longitude', input: 'decimal' },
  { key: 'seller_name', label: 'Seller name', max: 160 },
  { key: 'seller_phone', label: 'Seller phone', input: 'tel', max: 40 },
  { key: 'seller_email', label: 'Seller email', input: 'email', max: 254 },
  { key: 'negotiation_notes', label: 'Pricing and negotiation notes', input: 'textarea', max: 4000 },
  { key: 'internal_comments', label: 'Internal comments', input: 'textarea', max: 4000 },
  { key: 'follow_up_notes', label: 'Follow-up notes', input: 'textarea', max: 4000 },
  { key: 'follow_up_at', label: 'Follow-up time (India time)', input: 'datetime-local' },
];
export const configurationFields: Field[] = [
  { key: 'label', label: 'Configuration name', required: true, max: 120 },
  { key: 'bhk', label: 'Bedrooms (BHK)', input: 'number' },
  { key: 'bathrooms', label: 'Bathrooms', input: 'number' },
  { key: 'parking', label: 'Parking spaces', input: 'number' },
  { key: 'carpet_sq_ft', label: 'Carpet area (sq ft)', input: 'number' },
  { key: 'built_up_sq_ft', label: 'Built-up area (sq ft)', input: 'number' },
  { key: 'plot_sq_ft', label: 'Plot area (sq ft)', input: 'number' },
  ...priceFields,
];

export type FieldValue = string | number | boolean | string[] | null;
export type Values = Record<string, FieldValue>;
export type MediaChoice = { id: string; approved: boolean; is_cover: boolean };
export type MediaItem = MediaChoice & { label: string; mime_type: string; kind: string; validated: boolean };
export type Status = 'draft' | 'published' | 'unpublished' | 'archived';
export type WorkingCopy = { revision: number; listing: Values; configurations: Values[]; media: MediaChoice[]; dirty: boolean; updated_at: string };
export type ActionResult = { error?: string };
export type { Field };

export function parseFields(form: FormData, fields: Field[], prefix = ''): Values {
  return Object.fromEntries(fields.map((field) => {
    const value = String(form.get(prefix + field.key) ?? '').trim();
    const fail = (reason: string) => { throw new Error(field.label + ' ' + reason); };
    if (field.input === 'check') return [field.key, value === 'on'];
    if (field.input === 'lines') {
      if (value.length > (field.max ?? 4000)) fail('is too long.');
      return [field.key, [...new Set(value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))]];
    }
    if (!value) {
      if (field.required) fail('is required.');
      return [field.key, null];
    }
    if (field.max && value.length > field.max) fail('is too long.');
    if (field.options && !field.options.some(([key]) => key === value)) fail('has an invalid choice.');
    if (field.input === 'price' || field.input === 'number' || field.input === 'decimal') {
      const number = Number(value);
      const precision = field.input === 'decimal' ? 6 : 2;
      if (!new RegExp('^-?\\d+(\\.\\d{1,' + precision + '})?$').test(value) || !Number.isFinite(number)) fail('must be a valid number.');
      if (field.input === 'price' && (number < 0 || number > 1e12)) fail('must be between ₹0 and ₹1 lakh crore.');
      if (field.key === 'bhk' && (number < 0 || number > 99 || number * 2 % 1 !== 0)) fail('must be 0–99, in half-bedroom steps.');
      if (['bathrooms','parking'].includes(field.key) && (number < 0 || number > 32767 || !Number.isInteger(number))) fail('must be a whole number between 0 and 32,767.');
      if (field.key.endsWith('_sq_ft') && (number <= 0 || number >= 1e10)) fail('must be greater than zero and below 10 billion.');
      if (field.key === 'latitude' && Math.abs(number) > 90 || field.key === 'longitude' && Math.abs(number) > 180) fail('is out of range.');
      return [field.key, field.input === 'price' ? Math.round(number * 100) : number];
    }
    if (field.input === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value)) fail('is not a valid date.');
    if (field.input === 'datetime-local' && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value + '+05:30')))) fail('is not a valid time.');
    return [field.key, field.input === 'datetime-local' ? value + '+05:30' : value];
  }));
}

export function validatePrice(values: Values) {
  const minimum = values.price_min_paise;
  const maximum = values.price_max_paise;
  if (typeof maximum === 'number' && (typeof minimum !== 'number' || maximum < minimum)) {
    throw new Error('The upper price must be at least the asking price.');
  }
  if (values.price_period && typeof minimum !== 'number') throw new Error('Enter an asking price before choosing a price period.');
}
