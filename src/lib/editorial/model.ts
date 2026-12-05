export const editorialSections = {
  news: { label: 'News', singular: 'news article', description: 'Real estate developments, policy updates and infrastructure news from Pune and Maharashtra.' },
  blogs: { label: 'Blogs', singular: 'blog post', description: 'Perspectives and practical guidance from the owners of Pranjali Properties.' },
} as const;

export type Section = keyof typeof editorialSections;
export const isSection = (value: string): value is Section => value === 'news' || value === 'blogs';
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const imageIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const editorialBucket = 'editorial-media';
export const imagePrefix = '/media/editorial/';
export const supportedImageTypes = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
]);

export type Node = {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: Node[];
};

export type ArticleData = {
  title: string;
  excerpt?: string;
  byline?: string;
  source?: string;
  cover?: string;
  coverAlt?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  property?: string;
  body?: Node;
};

export type Entry = { slug: string; publishedAt: string; modifiedAt?: string; data: ArticleData };
export type Detail = Entry & { related: Entry[] };
export type Listing = { items: Entry[]; total: number; tags: string[] };
export type Draft = { id: string; slug: string; status: 'draft' | 'published' | 'unpublished' | 'archived'; revision: number; draft: ArticleData };
export type OwnerSection = { item: Draft | null; items: { id: string; title: string; status: Draft['status']; updated_at: string }[]; total: number; images: string[]; authors: string[] };

export const editorialHref = (section: Section, slug?: string) => '/' + section + (slug ? '/' + slug : '');
export const ownerEditorialHref = (section: Section, id?: string) => '/admin/editorial/' + section + (id ? '/' + id : '');

export function safeEditorialLink(value: unknown) {
  if (typeof value !== 'string' || value.length > 600 || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && value.startsWith('https://')) return url.href;
  } catch { /* Invalid address. */ }
}

export function editorialImageId(src: unknown) {
  if (typeof src !== 'string' || !src.startsWith(imagePrefix)) return;
  const id = src.slice(imagePrefix.length);
  return id.length === 36 && imageIdPattern.test(id) ? id : undefined;
}

export function readingTime(node?: Node) {
  function collect(item: Node): string {
    return item.text ?? (item.content ?? []).map(collect).join(item.type === 'paragraph' ? '' : ' ');
  }
  const words = node ? collect(node).trim().split(/\s+/u).filter(Boolean).length : 0;
  return Math.max(1, Math.ceil(words / 220));
}

const formatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
export const editorialDate = (iso: string) => formatter.format(new Date(iso));

export function pageNumber(value?: string | string[]) {
  const page = Number(typeof value === 'string' ? value : 1);
  return Number.isInteger(page) && page > 0 && page <= 1000 ? page : 1;
}
