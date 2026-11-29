begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
alter table private.owners enable row level security;

create function public.has_owner_membership() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from private.owners where user_id = (select auth.uid()) and enabled);
$$;

create function public.is_owner() returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal' = 'aal2', false) and public.has_owner_membership();
$$;

revoke all on function public.has_owner_membership(), public.is_owner() from public, anon, authenticated;
grant execute on function public.has_owner_membership(), public.is_owner() to authenticated;

create table public.developers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (length(slug) <= 160 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  short_description text,
  description text,
  property_type text not null check (property_type in ('residential', 'commercial')),
  transaction_type text not null check (transaction_type in ('sale', 'rent', 'lease')),
  listing_category text not null default 'individual' check (listing_category in ('individual', 'resale', 'new-project')),
  kind text check (kind in ('apartment', 'villa', 'office', 'retail', 'warehouse')),
  locality text not null check (char_length(btrim(locality)) between 1 and 120),
  city text not null default 'Pune' check (char_length(btrim(city)) between 1 and 120),
  neighbourhood text check (char_length(btrim(neighbourhood)) between 1 and 120),
  public_address text check (char_length(btrim(public_address)) between 1 and 500),
  public_location_label text check (char_length(btrim(public_location_label)) between 1 and 200),
  amenities text[] not null default '{}',
  price_min_paise bigint check (price_min_paise between 0 and 100000000000000),
  price_max_paise bigint check (price_max_paise is null or (price_min_paise is not null and price_max_paise between price_min_paise and 100000000000000)),
  price_period text check (price_period is null or (price_min_paise is not null and price_period in ('month', 'year'))),
  possession_status text check (possession_status in ('ready', 'under-construction', 'upcoming')),
  possession_date date,
  developer_id uuid references public.developers(id) on delete set null,
  rera_number text,
  availability text not null default 'available' check (availability in ('available', 'under-offer', 'unavailable')),
  publication_status text not null default 'draft' check (publication_status in ('draft', 'published', 'unpublished', 'archived')),
  approved_at timestamptz,
  published_at timestamptz,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (publication_status <> 'published' or published_at is not null)
);

create table public.property_private_details (
  property_id uuid primary key references public.properties(id) on delete cascade,
  street_address text,
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  seller_name text,
  seller_phone text,
  seller_email text,
  negotiation_notes text,
  internal_comments text,
  follow_up_notes text,
  follow_up_at timestamptz,
  internal_specifications jsonb not null default '{}' check (jsonb_typeof(internal_specifications) = 'object'),
  internal_metadata jsonb not null default '{}' check (jsonb_typeof(internal_metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);

create table public.property_configurations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 120),
  bhk numeric(4,1) check (bhk between 0 and 99 and mod(bhk, 0.5) = 0),
  carpet_sq_ft numeric(12,2) check (carpet_sq_ft > 0),
  built_up_sq_ft numeric(12,2) check (built_up_sq_ft > 0),
  plot_sq_ft numeric(12,2) check (plot_sq_ft > 0),
  bathrooms smallint check (bathrooms >= 0),
  parking smallint check (parking >= 0),
  price_min_paise bigint check (price_min_paise between 0 and 100000000000000),
  price_max_paise bigint check (price_max_paise is null or (price_min_paise is not null and price_max_paise between price_min_paise and 100000000000000)),
  price_period text check (price_period is null or (price_min_paise is not null and price_period in ('month', 'year'))),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.property_media (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  kind text not null check (kind in ('photo', 'floor-plan', 'brochure', 'document')),
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  bytes integer not null check (bytes between 1 and 4194304),
  label text not null check (char_length(btrim(label)) between 1 and 160),
  alt_text text,
  caption text,
  position integer not null default 0 check (position >= 0),
  is_cover boolean not null default false check (not is_cover or kind = 'photo'),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (object_path ~ ('^' || property_id::text || '/' || kind || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')),
  check (right(object_path, 4) = case mime_type when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then 'webp' else '.pdf' end),
  check (kind <> 'photo' or mime_type <> 'application/pdf'),
  check (kind <> 'brochure' or mime_type = 'application/pdf')
);

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties(id) on delete set null,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 160),
  phone text not null check (char_length(btrim(phone)) between 7 and 40),
  email text,
  message text not null check (char_length(btrim(message)) between 1 and 5000),
  preferred_contact_time text,
  status text not null default 'new' check (status in ('new', 'contacted', 'follow-up', 'visit-scheduled', 'converted', 'closed')),
  assigned_to uuid references private.owners(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.enquiry_activities (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  actor_id uuid references private.owners(user_id) on delete set null,
  note text not null check (char_length(btrim(note)) between 1 and 5000),
  follow_up_at timestamptz,
  created_at timestamptz not null default now()
);

create index properties_catalogue_idx on public.properties (property_type, transaction_type, published_at desc, slug) where publication_status = 'published' and approved_at is not null;
create index properties_featured_idx on public.properties (published_at desc, slug) where featured and publication_status = 'published' and approved_at is not null;
create index properties_developer_idx on public.properties (developer_id);
create index configurations_property_idx on public.property_configurations (property_id, position, id);
create index media_property_idx on public.property_media (property_id, position, id);
create unique index media_one_cover_idx on public.property_media (property_id) where is_cover;
create index enquiries_property_idx on public.enquiries (property_id);
create index enquiries_inbox_idx on public.enquiries (status, created_at desc);
create index enquiries_owner_idx on public.enquiries (assigned_to);
create index activities_enquiry_idx on public.enquiry_activities (enquiry_id, created_at);

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function private.touch_updated_at() from public, anon, authenticated;

do $$
declare relation text;
begin
  foreach relation in array array['developers', 'properties', 'property_private_details', 'property_configurations', 'property_media', 'enquiries', 'enquiry_activities'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant select, insert, update, delete on public.%I to authenticated', relation);
    execute format('create policy owner_manage on public.%I for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()))', relation);
    if relation <> 'enquiry_activities' then
      execute format('create trigger update_timestamp before update on public.%I for each row execute function private.touch_updated_at()', relation);
    end if;
  end loop;
end;
$$;

create function public.is_public_property(status text, approval timestamptz, publication timestamptz) returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(status = 'published' and approval is not null and approval <= statement_timestamp()
    and publication is not null and publication <= statement_timestamp(), false);
$$;
revoke all on function public.is_public_property(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.is_public_property(text, timestamptz, timestamptz) to anon, authenticated;

-- The view owner can read the base tables. Every projection therefore has an
-- explicit publication gate, a fixed column list and a security barrier.
-- Keep the private schema out of the hosted Data API's exposed schemas.
create view private.catalogue_properties with (security_barrier = true) as
select id, slug, title, short_description, description, property_type, transaction_type,
  listing_category, kind, city, locality, neighbourhood, public_address, public_location_label,
  amenities, price_min_paise, price_max_paise, price_period, possession_status, possession_date,
  rera_number, featured, published_at
from public.properties
where public.is_public_property(publication_status, approved_at, published_at);

create view private.catalogue_configurations with (security_barrier = true) as
select c.id, c.property_id, c.label, c.bhk, c.carpet_sq_ft, c.built_up_sq_ft, c.plot_sq_ft,
  c.bathrooms, c.parking, c.price_min_paise, c.price_max_paise, c.price_period, c.position
from public.property_configurations c join private.catalogue_properties p on p.id = c.property_id;

create view private.catalogue_media with (security_barrier = true) as
select m.id, m.property_id, m.kind, m.object_path, m.mime_type, m.label, m.alt_text, m.caption, m.position, m.is_cover
from public.property_media m join private.catalogue_properties p on p.id = m.property_id
where m.approved;

grant usage on schema private to anon, authenticated;
revoke all on private.owners, private.catalogue_properties, private.catalogue_configurations, private.catalogue_media from public, anon, authenticated;
grant select on private.catalogue_properties, private.catalogue_configurations, private.catalogue_media to anon, authenticated;

commit;
