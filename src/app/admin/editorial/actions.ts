'use server';

import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/supabase/owner';
import { cleanDocument } from '@/lib/editorial/document';
import { imageIdPattern, isSection, ownerEditorialHref, safeEditorialLink, slugPattern, type ArticleData } from '@/lib/editorial/model';

type State = { error?: string };

function field(form: FormData, key: string, max: number, label: string) {
  const value = form.get(key);
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max) throw new Error(label + ' is too long.');
  return text;
}

export async function createEditorial(section: string, _state: State, form: FormData): Promise<State> {
  const client = await requireOwner();
  if (!isSection(section)) return { error: 'Unknown editorial section.' };
  const title = form.get('title');
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) return { error: 'Enter a title up to 160 characters.' };
  const { data, error } = await client.rpc('editorial_create', { p_section: section, p_title: title.trim() });
  if (error || typeof data !== 'string') return { error: 'Could not create a draft. Please try again.' };
  redirect(ownerEditorialHref(section, data) + '?notice=created');
}

export async function saveEditorial(section: string, id: string, revision: number, _state: State, form: FormData): Promise<State> {
  const client = await requireOwner();
  if (!isSection(section) || id.length !== 36 || !imageIdPattern.test(id) || !Number.isSafeInteger(revision) || revision < 1) return { error: 'Invalid draft.' };
  let data: ArticleData;
  try {
    const title = field(form, 'title', 160, 'Title');
    if (!title) throw new Error('Enter a title.');
    const source = section === 'news' ? field(form, 'source', 590, 'Source link') : '';
    const sourceLink = source && safeEditorialLink(source);
    if (source && (!sourceLink || !sourceLink.startsWith('https://') || sourceLink.length > 600)) throw new Error('Enter a valid HTTPS link for the original source.');
    const cover = field(form, 'cover', 36, 'Cover image');
    if (cover && (cover.length !== 36 || !imageIdPattern.test(cover))) throw new Error('Choose an uploaded cover image.');
    const property = field(form, 'property', 160, 'Property link').replace(/^\/properties\//, '');
    if (property && !slugPattern.test(property)) throw new Error('Enter a property URL path such as /properties/example.');
    const tagText = field(form, 'tags', 250, 'Tags');
    const tags = [...new Map(tagText.split(',').map((tag) => tag.trim()).filter(Boolean).map((tag) => [tag.toLowerCase(), tag])).values()];
    if (tags.length > 8 || tags.some((tag) => tag.length > 30)) throw new Error('Add up to eight tags of 30 characters each.');
    const body = cleanDocument(JSON.parse(field(form, 'body', 150_000, 'Article')));
    const byline = section === 'blogs'
      ? field(form, 'newByline', 100, 'New author name') || field(form, 'byline', 100, 'Author')
      : field(form, 'byline', 100, 'Author or source');
    data = { title, excerpt: field(form, 'excerpt', 320, 'Summary'), byline, source: sourceLink || '', cover,
      coverAlt: field(form, 'coverAlt', 180, 'Cover description'), tags, seoTitle: field(form, 'seoTitle', 100, 'SEO title'),
      seoDescription: field(form, 'seoDescription', 220, 'SEO description'), property, body };
  } catch (error) {
    return { error: error instanceof SyntaxError ? 'The article could not be read. Please try again.'
      : error instanceof Error ? error.message : 'Review the article fields and try again.' };
  }
  const { error } = await client.rpc('editorial_save', { p_section: section, p_id: id, p_revision: revision, p_data: data });
  if (error) return { error: error.code === '40001' ? 'Another owner updated this article. Reload the draft before saving.' : 'Check the article formatting and selected images, then try again.' };
  redirect(ownerEditorialHref(section, id) + '?notice=saved');
}

export async function transitionEditorial(section: string, id: string, revision: number, action: string, _state: State, form: FormData): Promise<State> {
  const client = await requireOwner();
  if (!isSection(section) || id.length !== 36 || !imageIdPattern.test(id) || !['published','unpublished','archived'].includes(action)
    || !Number.isSafeInteger(revision) || revision < 1 || !form.has('confirm')) return { error: 'Confirm this change before continuing.' };
  const { error } = await client.rpc('editorial_transition', { p_section: section, p_id: id, p_revision: revision, p_action: action });
  if (error) return { error: error.code === '40001' ? 'This draft changed. Reload and review it before continuing.'
    : action === 'published' ? 'Add a summary, byline and article text. Add a description if you chose a cover image.' : 'This status change could not be saved.' };
  redirect(ownerEditorialHref(section, id) + '?notice=' + action);
}
