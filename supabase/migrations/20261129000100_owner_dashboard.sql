begin;

create table public.property_working_copies (
  property_id uuid primary key references public.properties(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  listing jsonb not null check (jsonb_typeof(listing) = 'object'),
  configurations jsonb not null default '[]' check (jsonb_typeof(configurations) = 'array'),
  media jsonb not null default '[]' check (jsonb_typeof(media) = 'array'),
  dirty boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.property_audit (
  id bigint generated always as identity primary key,
  property_id uuid not null references public.properties(id),
  actor_id uuid not null,
  action text not null check (action in ('created','edited','published','unpublished','archived')),
  revision integer not null,
  created_at timestamptz not null default now()
);
create index property_audit_history_idx on public.property_audit(property_id, id desc);

alter table public.property_media add column validated_at timestamptz;
alter table public.property_media add column retired_at timestamptz;
alter table public.property_media add column purged_at timestamptz;
alter table public.property_media add constraint property_media_retired_private check (retired_at is null or not approved);

alter table public.property_working_copies enable row level security;
alter table public.property_audit enable row level security;
revoke all on public.property_working_copies, public.property_audit from public, anon, authenticated;
grant select on public.property_working_copies, public.property_audit to authenticated;
create policy owner_read on public.property_working_copies for select to authenticated using ((select public.is_owner()));
create policy owner_read on public.property_audit for select to authenticated using ((select public.is_owner()));
revoke insert, update, delete, truncate on public.properties, public.property_configurations,
  public.property_private_details, public.property_media from public, anon, authenticated;
do $$
declare relation text;
begin
  foreach relation in array array['properties','property_configurations','property_private_details','property_media'] loop
    execute format('drop policy owner_manage on public.%I',relation);
    execute format('create policy owner_read on public.%I for select to authenticated using ((select public.is_owner()))',relation);
  end loop;
end;
$$;

drop policy owner_insert_property_objects on storage.objects;
drop policy owner_delete_property_objects on storage.objects;
-- Direct SELECT would also let a caller issue a reusable signed URL.
drop policy owner_read_property_objects on storage.objects;
drop policy approved_property_object on storage.objects;
grant select on public.property_media to service_role;
grant update (purged_at) on public.property_media to service_role;

-- Backfill the working copy with only editable fields. Keep existing catalogue rows live.
insert into public.property_working_copies(property_id, listing, configurations, media, dirty)
select p.id, to_jsonb(p) - array['id','slug','publication_status','approved_at','published_at','created_at','updated_at','developer_id'],
  coalesce((select jsonb_agg(to_jsonb(c) - array['id','property_id','created_at','updated_at'] order by c.position,c.id)
    from public.property_configurations c where c.property_id = p.id), '[]'),
  coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'approved',m.approved,'is_cover',m.is_cover) order by m.position,m.id)
    from public.property_media m where m.property_id = p.id), '[]'), false
from public.properties p;

create function public.admin_working_copy(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('slug',p.slug,'status',p.publication_status,
    'copy',to_jsonb(w) - 'property_id','details',coalesce(to_jsonb(d) - array[
      'property_id','created_at','updated_at','internal_specifications','internal_metadata'], '{}'),
    'files',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'label',m.label,
      'mime_type',m.mime_type,'kind',m.kind,'validated',m.validated_at is not null))
      from public.property_media m where m.property_id=p_id and m.retired_at is null), '[]'),
    'history',coalesce((select jsonb_agg(jsonb_build_object('action',recent.action,'created_at',recent.created_at,
      'mine',recent.actor_id=(select auth.uid())) order by recent.id desc)
      from (select id,action,created_at,actor_id from public.property_audit
        where property_id=p_id order by id desc limit 12) recent), '[]'))
  from public.property_working_copies w join public.properties p on p.id=w.property_id
  left join public.property_private_details d on d.property_id=w.property_id
  where w.property_id=p_id;
$$;
revoke all on function public.admin_working_copy(uuid) from public, anon, authenticated;
grant execute on function public.admin_working_copy(uuid) to authenticated;

create function private.admin_lock(p_id uuid, p_revision integer)
returns public.property_working_copies language plpgsql set search_path = '' as $$
declare result public.property_working_copies;
begin
  select * into result from public.property_working_copies where property_id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Listing not found'; end if;
  if result.revision is distinct from p_revision then
    raise exception using errcode = '40001', message = 'Listing has changed. Reload and review the latest version.';
  end if;
  if exists(select 1 from public.properties where id = p_id and publication_status = 'archived') then
    raise exception using errcode = '22023', message = 'This listing is archived';
  end if;
  return result;
end;
$$;

create function public.admin_create_property(p_title text, p_type text, p_transaction text, p_locality text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid := gen_random_uuid();
declare slug_base text;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  slug_base := trim(both '-' from left(regexp_replace(lower(p_title), '[^a-z0-9]+', '-', 'g'), 105));
  insert into public.properties(id,slug,title,property_type,transaction_type,locality)
  values (new_id,coalesce(nullif(slug_base,''),'property') || '-' || new_id::text,p_title,p_type,p_transaction,p_locality);
  insert into public.property_working_copies(property_id,listing)
  values (new_id,jsonb_build_object('title',p_title,'property_type',p_type,'transaction_type',p_transaction,
    'locality',p_locality,'city','Pune','listing_category','individual','availability','available','amenities','[]'::jsonb,'featured',false));
  insert into public.property_audit(property_id,actor_id,action,revision) values (new_id,auth.uid(),'created',1);
  return new_id;
end;
$$;

create function public.admin_save_property(p_id uuid,p_revision integer,p_listing jsonb,p_configurations jsonb,p_media jsonb,p_private jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_private public.property_private_details;
declare v_revision integer;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  perform private.admin_lock(p_id,p_revision);
  if p_listing is null or jsonb_typeof(p_listing) <> 'object' or p_private is null or jsonb_typeof(p_private) <> 'object'
    or p_configurations is null or jsonb_typeof(p_configurations) <> 'array' or jsonb_array_length(p_configurations) > 30
    or p_media is null or jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) > 60
    or octet_length(p_listing::text) > 65536 or octet_length(p_private::text) > 65536
    or octet_length(p_configurations::text) > 65536 or octet_length(p_media::text) > 32768 then
    raise invalid_parameter_value using message = 'Invalid listing payload';
  end if;
  if exists(select 1 from jsonb_object_keys(p_listing) as field(name) where name <> all(array[
    'title','property_type','transaction_type','locality','city','neighbourhood','listing_category','kind','availability',
    'short_description','description','price_min_paise','price_max_paise','price_period','possession_status',
    'possession_date','rera_number','amenities','featured','public_address','public_location_label'])) then
    raise invalid_parameter_value using message = 'Unrecognised listing field';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_media) as entry(id uuid, approved boolean, is_cover boolean)
    left join public.property_media m on m.id = entry.id and m.property_id = p_id and m.retired_at is null
    where m.id is null or (entry.approved and m.validated_at is null)
      or (entry.is_cover and (m.kind <> 'photo' or entry.approved is distinct from true)))
    or (select count(distinct entry.id) from jsonb_to_recordset(p_media) as entry(id uuid)) <> jsonb_array_length(p_media)
    or (select count(*) from jsonb_to_recordset(p_media) as entry(is_cover boolean) where entry.is_cover) > 1 then
    raise invalid_parameter_value using message = 'Invalid media selection';
  end if;

  v_private := jsonb_populate_record(null::public.property_private_details,p_private);
  insert into public.property_private_details(property_id,street_address,latitude,longitude,seller_name,seller_phone,seller_email,
    negotiation_notes,internal_comments,follow_up_notes,follow_up_at,internal_specifications,internal_metadata)
  values(p_id,v_private.street_address,v_private.latitude,v_private.longitude,v_private.seller_name,v_private.seller_phone,v_private.seller_email,
    v_private.negotiation_notes,v_private.internal_comments,v_private.follow_up_notes,v_private.follow_up_at,
    coalesce(v_private.internal_specifications,'{}'),coalesce(v_private.internal_metadata,'{}'))
  on conflict(property_id) do update set street_address=excluded.street_address,latitude=excluded.latitude,longitude=excluded.longitude,
    seller_name=excluded.seller_name,seller_phone=excluded.seller_phone,seller_email=excluded.seller_email,
    negotiation_notes=excluded.negotiation_notes,internal_comments=excluded.internal_comments,follow_up_notes=excluded.follow_up_notes,
    follow_up_at=excluded.follow_up_at,internal_specifications=coalesce(v_private.internal_specifications,property_private_details.internal_specifications),
    internal_metadata=coalesce(v_private.internal_metadata,property_private_details.internal_metadata);

  -- Files never approved on the live version can be retired immediately.
  update public.property_media m set retired_at=statement_timestamp(), is_cover=false
  where m.property_id=p_id and m.retired_at is null and not m.approved
    and not exists(select 1 from jsonb_to_recordset(p_media) as entry(id uuid) where entry.id=m.id);

  update public.property_working_copies set listing=p_listing, configurations=p_configurations, media=p_media,
    revision=revision+1, dirty=true, updated_at=statement_timestamp()
  where property_id=p_id returning revision into v_revision;
  insert into public.property_audit(property_id,actor_id,action,revision) values (p_id,auth.uid(),'edited',v_revision);
  return v_revision;
end;
$$;

create function public.admin_property_transition(p_id uuid,p_revision integer,p_action text,p_confirm_location boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare copy public.property_working_copies;
declare listing public.properties;
declare current_status text;
declare v_revision integer;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  copy := private.admin_lock(p_id,p_revision);
  select publication_status into current_status from public.properties where id=p_id;
  if p_action = 'published' then
    listing := jsonb_populate_record(null::public.properties,copy.listing);
    if (listing.public_address is not null or listing.public_location_label is not null) and p_confirm_location is distinct from true then
      raise invalid_parameter_value using message = 'Confirm the public address or location before publishing';
    end if;
    if exists(select 1 from jsonb_to_recordset(copy.media) as entry(id uuid,approved boolean)
      left join public.property_media m on m.id=entry.id and m.property_id=p_id and m.retired_at is null
      where m.id is null or (entry.approved and m.validated_at is null)) then
      raise invalid_parameter_value using message = 'A selected file needs a validated upload';
    end if;
    update public.properties set title=listing.title, short_description=listing.short_description,
      description=listing.description, property_type=listing.property_type, transaction_type=listing.transaction_type,
      listing_category=listing.listing_category, kind=listing.kind, city=listing.city, locality=listing.locality,
      neighbourhood=listing.neighbourhood, public_address=listing.public_address, public_location_label=listing.public_location_label,
      amenities=listing.amenities, price_min_paise=listing.price_min_paise, price_max_paise=listing.price_max_paise,
      price_period=listing.price_period, possession_status=listing.possession_status, possession_date=listing.possession_date,
      rera_number=listing.rera_number, availability=listing.availability, featured=listing.featured,
      publication_status='published', approved_at=statement_timestamp(),
      published_at=case when current_status='published' then published_at else statement_timestamp() end
      where id=p_id;

    delete from public.property_configurations where property_id=p_id;
    insert into public.property_configurations(property_id,label,bhk,carpet_sq_ft,built_up_sq_ft,plot_sq_ft,bathrooms,parking,
      price_min_paise,price_max_paise,price_period,position)
    select p_id,c.label,c.bhk,c.carpet_sq_ft,c.built_up_sq_ft,c.plot_sq_ft,c.bathrooms,c.parking,
      c.price_min_paise,c.price_max_paise,c.price_period,(entry.position-1)::integer
    from jsonb_array_elements(copy.configurations) with ordinality as entry(value,position)
    cross join lateral jsonb_populate_record(null::public.property_configurations,entry.value) c;

    update public.property_media set approved=false,is_cover=false where property_id=p_id and (approved or is_cover);
    update public.property_media m set approved=coalesce((entry.value->>'approved')::boolean,false),
      is_cover=coalesce((entry.value->>'is_cover')::boolean,false), position=(entry.position-1)::integer
    from jsonb_array_elements(copy.media) with ordinality as entry(value,position)
    where m.property_id=p_id and m.id=(entry.value->>'id')::uuid;
    update public.property_media m set retired_at=statement_timestamp()
    where m.property_id=p_id and m.retired_at is null
      and not exists(select 1 from jsonb_to_recordset(copy.media) as entry(id uuid) where entry.id=m.id);
  elsif p_action = 'unpublished' and current_status = 'published' then
    update public.properties set publication_status='unpublished',approved_at=null where id=p_id;
  elsif p_action = 'archived' then
    update public.properties set publication_status='archived',approved_at=null where id=p_id;
  else
    raise invalid_parameter_value using message = 'This action is unavailable for the current status';
  end if;

  update public.property_working_copies set revision=revision+1,
    dirty=case when p_action='published' then false else dirty end, updated_at=statement_timestamp()
  where property_id=p_id returning revision into v_revision;
  insert into public.property_audit(property_id,actor_id,action,revision) values(p_id,auth.uid(),p_action,v_revision);
  return v_revision;
end;
$$;

-- This receipt is accessible only to the server that inspected the uploaded bytes.
create function public.admin_register_media(p_id uuid,p_revision integer,p_actor uuid,p_media_id uuid,p_kind text,
  p_path text,p_label text,p_mime text,p_bytes integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_revision integer;
begin
  if not exists(select 1 from private.owners where user_id=p_actor and enabled) then raise insufficient_privilege; end if;
  perform private.admin_lock(p_id,p_revision);
  if (select jsonb_array_length(media) from public.property_working_copies where property_id=p_id) >= 60 then
    raise invalid_parameter_value using message = 'A listing can hold up to 60 files';
  end if;
  if p_path is distinct from (p_id::text || '/' || p_kind || '/' || p_media_id::text || case p_mime
    when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp' when 'application/pdf' then '.pdf' end)
    or not exists(select 1 from storage.objects where bucket_id='property-media' and name=p_path) then
    raise invalid_parameter_value using message = 'Validated upload is missing';
  end if;
  insert into public.property_media(id,property_id,kind,object_path,label,mime_type,bytes,validated_at)
  values(p_media_id,p_id,p_kind,p_path,p_label,p_mime,p_bytes,statement_timestamp());
  update public.property_working_copies set media=media || jsonb_build_array(jsonb_build_object('id',p_media_id,'approved',false,'is_cover',false)),
    revision=revision+1, dirty=true, updated_at=statement_timestamp()
  where property_id=p_id returning revision into v_revision;
  insert into public.property_audit(property_id,actor_id,action,revision) values(p_id,p_actor,'edited',v_revision);
  return v_revision;
end;
$$;

revoke all on function private.admin_lock(uuid,integer) from public, anon, authenticated;
revoke all on function public.admin_create_property(text,text,text,text),
  public.admin_save_property(uuid,integer,jsonb,jsonb,jsonb,jsonb), public.admin_property_transition(uuid,integer,text,boolean),
  public.admin_register_media(uuid,integer,uuid,uuid,text,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.admin_create_property(text,text,text,text),
  public.admin_save_property(uuid,integer,jsonb,jsonb,jsonb,jsonb), public.admin_property_transition(uuid,integer,text,boolean) to authenticated;
grant execute on function public.admin_register_media(uuid,integer,uuid,uuid,text,text,text,text,integer) to service_role;

commit;
