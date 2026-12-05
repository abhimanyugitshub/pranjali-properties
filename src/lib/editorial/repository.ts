import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { publicSupabase } from '@/lib/supabase/clients';
import { requireOwner } from '@/lib/supabase/owner';
import { imageIdPattern, slugPattern, type Detail, type Listing, type OwnerSection, type Section } from './model';

export async function listEditorial(section: Section, q: string, tag: string, page: number): Promise<Listing> {
  const client = publicSupabase();
  if (!client) return { items: [], total: 0, tags: [] };
  const { data, error } = await client.rpc('editorial_list', { p_section: section, p_q: q, p_tag: tag, p_page: page });
  if (error || !data) throw new Error('Could not load editorial articles.');
  return data;
}

export const findEditorial = cache(async (section: Section, slug: string): Promise<Detail | null> => {
  if (slug.length > 160 || !slugPattern.test(slug)) return null;
  const client = publicSupabase();
  if (!client) return null;
  const { data, error } = await client.rpc('editorial_detail', { p_section: section, p_slug: slug });
  if (error) throw new Error('Could not load this article.');
  return data;
});

export const relatedProperty = cache(async (slug?: string): Promise<{ title: string; slug: string } | null> => {
  if (!slug || !slugPattern.test(slug)) return null;
  const client = publicSupabase();
  if (!client) return null;
  const { data } = await client.rpc('catalogue_detail', { p_slug: slug });
  return data ? { title: data.title, slug: data.slug } : null;
});

export async function ownerEditorial(section: Section, id?: string, page = 1): Promise<OwnerSection> {
  const client = await requireOwner();
  if (id && (id.length !== 36 || !imageIdPattern.test(id))) notFound();
  const { data, error } = await client.rpc('editorial_owner', { p_section: section, p_id: id, p_page: page });
  if (error) throw new Error('Could not load editorial drafts.');
  if (!data || id && !data.item) notFound();
  return data;
}
