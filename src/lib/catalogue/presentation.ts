import type { PropertyPrice, Transaction } from './model';

const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const transactionLabel: Record<Transaction, string> = { sale: 'For sale', rent: 'For rent', lease: 'For lease' };

export const areaLabel = (area: number) => `${numberFormat.format(area)} sq ft`;
export const isDirectPhoto = (src: string) => src.startsWith('https://') || src.startsWith('/media/') || src.startsWith('/admin/media/');

export function priceLabel(price: PropertyPrice) {
  const minimum = `₹${numberFormat.format(price.minPaise / 100)}`;
  const maximum = price.maxPaise !== undefined && price.maxPaise > price.minPaise ? ` – ₹${numberFormat.format(price.maxPaise / 100)}` : '';
  return `${minimum}${maximum}${price.period ? ` / ${price.period}` : ''}`;
}

export function possessionDateLabel(date?: string) {
  if (!date) return undefined;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? dateFormat.format(timestamp) : undefined;
}

export function safeMediaHref(href?: string) {
  if (!href || /[\\\u0000-\u0020\u007f]/.test(href)) return undefined;
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}
