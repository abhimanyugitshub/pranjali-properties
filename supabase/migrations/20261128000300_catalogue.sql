begin;

-- Public RPCs run with the caller's permissions against the read-only, allowlisted projections.

create function private.catalogue_price(minimum bigint, maximum bigint, period text) returns jsonb
language sql immutable security invoker set search_path = '' as $$
  select case when minimum is not null then jsonb_build_object('minPaise', minimum, 'maxPaise', maximum, 'period', period) end;
$$;

create function private.catalogue_card(p private.catalogue_properties) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'slug', p.slug, 'title', p.title, 'type', p.property_type, 'transaction', p.transaction_type,
    'kind', p.kind, 'category', p.listing_category, 'locality', p.locality, 'city', p.city,
    'neighbourhood', p.neighbourhood,
    'price', private.catalogue_price(p.price_min_paise, p.price_max_paise, p.price_period),
    'possession', case when p.possession_status is not null or p.possession_date is not null then
      jsonb_build_object('status', p.possession_status, 'date', p.possession_date) end,
    'cover', (select jsonb_build_object('src', '/media/' || m.id, 'alt', coalesce(m.alt_text, ''), 'caption', m.caption)
      from private.catalogue_media m where m.property_id = p.id and m.kind = 'photo'
      order by m.is_cover desc, m.position, m.id limit 1),
    'configurations', coalesce((select jsonb_agg(jsonb_build_object(
      'label', c.label, 'bhk', c.bhk, 'carpetSqFt', c.carpet_sq_ft, 'builtUpSqFt', c.built_up_sq_ft,
      'plotSqFt', c.plot_sq_ft, 'bathrooms', c.bathrooms, 'parking', c.parking,
      'price', private.catalogue_price(c.price_min_paise, c.price_max_paise, c.price_period)
    ) order by c.position, c.id) from private.catalogue_configurations c where c.property_id = p.id), '[]'::jsonb)
  ));
$$;

create function public.catalogue_search(
  p_q text default null, p_type text default null, p_transaction text default null,
  p_kind text default null, p_possession text default null, p_bhk numeric default null,
  p_min_paise bigint default null, p_max_paise bigint default null,
  p_min_area numeric default null, p_max_area numeric default null, p_sort text default 'newest',
  p_page bigint default 1, p_scope_type text default null, p_scope_transaction text default null,
  p_featured boolean default false
) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with terms as (
    select term from regexp_split_to_table(lower(normalize(left(coalesce(p_q, ''), 120), NFKC)), '[[:space:]]+') as t(term)
    where term <> ''
  ), scoped as materialized (
    select p.id, p.slug, p.title, p.locality, p.city, p.neighbourhood, p.property_type, p.transaction_type,
      p.kind, p.possession_status, p.published_at, p.price_min_paise, p.price_max_paise
    from private.catalogue_properties p
    where (p_scope_type is null or p.property_type = p_scope_type)
      and (p_scope_transaction is null or p.transaction_type = p_scope_transaction)
      and (not coalesce(p_featured, false) or p.featured)
  ), matching as materialized (
    select p.id, p.slug, p.published_at, coalesce(p.price_min_paise, (
      select min(c.price_min_paise) from private.catalogue_configurations c where c.property_id = p.id
    )) as asking_price
    from scoped p
    where (p_type is null or p.property_type = p_type)
      and (p_transaction is null or p.transaction_type = p_transaction)
      and (p_kind is null or p.kind = p_kind)
      and (p_possession is null or p.possession_status = p_possession)
      and not exists (select 1 from terms t where strpos(lower(normalize(concat_ws(' ', p.title, p.neighbourhood, p.locality, p.city), NFKC)), t.term) = 0)
      and ((p_min_paise is null and p_max_paise is null) or case when p.price_min_paise is not null then
        (p_min_paise is null or coalesce(p.price_max_paise, p.price_min_paise) >= p_min_paise)
        and (p_max_paise is null or p.price_min_paise <= p_max_paise)
      else exists (select 1 from private.catalogue_configurations c where c.property_id = p.id and c.price_min_paise is not null
        and (p_min_paise is null or coalesce(c.price_max_paise, c.price_min_paise) >= p_min_paise)
        and (p_max_paise is null or c.price_min_paise <= p_max_paise)) end)
      and ((p_bhk is null and p_min_area is null and p_max_area is null) or exists (
        select 1 from private.catalogue_configurations c where c.property_id = p.id
          and (p_bhk is null or c.bhk = p_bhk)
          and (p_min_area is null or c.carpet_sq_ft >= p_min_area)
          and (p_max_area is null or c.carpet_sq_ft <= p_max_area)
      ))
  ), counts as (
    select (select count(*) from scoped) as scope_total, count(*) as total, ((count(*) + 8) / 9) as page_count from matching
  ), bounds as (
    select *, least(greatest(coalesce(p_page, 1), 1), greatest(page_count, 1)) as page from counts
  ), windowed as (
    select id, row_number() over (order by
      case when p_sort = 'price-asc' then asking_price end asc nulls last,
      case when p_sort = 'price-desc' then asking_price end desc nulls last,
      published_at desc, slug
    ) as position from matching
  )
  select jsonb_build_object('scopeTotal', b.scope_total, 'total', b.total, 'page', b.page,
    'pageCount', b.page_count, 'items', coalesce((select jsonb_agg(private.catalogue_card(p) order by w.position)
      from windowed w join private.catalogue_properties p on p.id = w.id
      where w.position > (b.page - 1) * 9 and w.position <= b.page * 9), '[]'::jsonb))
  from bounds b;
$$;

create function public.catalogue_detail(p_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.catalogue_card(p) || jsonb_strip_nulls(jsonb_build_object(
    'description', coalesce(nullif(btrim(p.description), ''), nullif(btrim(p.short_description), '')),
    'address', p.public_address, 'locationLabel', p.public_location_label,
    'reraNumber', p.rera_number, 'amenities', p.amenities,
    'gallery', coalesce((select jsonb_agg(jsonb_build_object('src', '/media/' || m.id,
      'alt', coalesce(m.alt_text, ''), 'caption', m.caption) order by m.position, m.id)
      from private.catalogue_media m where m.property_id = p.id and m.kind = 'photo'), '[]'::jsonb),
    'floorPlans', coalesce(media.plans, '[]'::jsonb), 'brochures', coalesce(media.brochures, '[]'::jsonb),
    'documents', coalesce(media.documents, '[]'::jsonb)
  ))
  from private.catalogue_properties p
  cross join lateral (
    select jsonb_agg(f.item order by f.position, f.id) filter (where f.kind = 'floor-plan') as plans,
      jsonb_agg(f.item order by f.position, f.id) filter (where f.kind = 'brochure') as brochures,
      jsonb_agg(f.item order by f.position, f.id) filter (where f.kind = 'document') as documents
    from (select m.id, m.position, m.kind, jsonb_build_object('href', '/media/' || m.id, 'label', m.label,
        'format', case when m.mime_type = 'application/pdf' then 'PDF' else 'Image' end) as item
      from private.catalogue_media m where m.property_id = p.id and m.kind <> 'photo') f
  ) media
  where p.slug = p_slug;
$$;

create function public.catalogue_related(p_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(private.catalogue_card(p) order by choice.score desc, p.published_at desc, p.slug), '[]'::jsonb)
  from private.catalogue_properties source
  cross join lateral (
    select candidate.id, (candidate.locality = source.locality)::integer * 2
      + (candidate.transaction_type = source.transaction_type)::integer as score
    from private.catalogue_properties candidate where candidate.id <> source.id and candidate.property_type = source.property_type
    order by score desc, candidate.published_at desc, candidate.slug limit 3
  ) choice join private.catalogue_properties p on p.id = choice.id
  where source.slug = p_slug;
$$;

-- File delivery uses this lookup instead of granting direct access to media rows.
create function public.catalogue_media(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('object_path', m.object_path, 'mime_type', m.mime_type, 'kind', m.kind)
  from private.catalogue_media m where m.id = p_id;
$$;

revoke all on function private.catalogue_price(bigint,bigint,text), private.catalogue_card(private.catalogue_properties),
  public.catalogue_detail(text), public.catalogue_related(text), public.catalogue_media(uuid),
  public.catalogue_search(text,text,text,text,text,numeric,bigint,bigint,numeric,numeric,text,bigint,text,text,boolean) from public, anon, authenticated;
grant execute on function private.catalogue_price(bigint,bigint,text), private.catalogue_card(private.catalogue_properties),
  public.catalogue_detail(text), public.catalogue_related(text), public.catalogue_media(uuid),
  public.catalogue_search(text,text,text,text,text,numeric,bigint,bigint,numeric,numeric,text,bigint,text,text,boolean) to anon, authenticated;

commit;
