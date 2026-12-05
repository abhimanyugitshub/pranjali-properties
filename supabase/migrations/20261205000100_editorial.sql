begin;

create table public.editorial_articles (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('news','blogs')),
  slug text not null check (length(slug) <= 160 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status text not null default 'draft' check (status in ('draft','published','unpublished','archived')),
  revision integer not null default 1 check (revision > 0),
  draft jsonb not null default '{}' check (jsonb_typeof(draft) = 'object'),
  live jsonb check (jsonb_typeof(live) = 'object'),
  published_at timestamptz,
  approved_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(section,slug),
  check (status <> 'published' or (live is not null and published_at is not null and approved_at is not null))
);
create index editorial_public_order on public.editorial_articles(section,published_at desc,slug) where status='published';

create table public.editorial_authors (
  name text primary key check (length(btrim(name)) between 1 and 100)
);
create table public.editorial_images (
  id uuid primary key,
  article_id uuid not null references public.editorial_articles(id),
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  bytes integer not null check (bytes between 1 and 4194304),
  created_at timestamptz not null default now(),
  check (object_path = article_id::text || '/' || id::text || case mime_type
    when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp' end)
);
create index editorial_images_article on public.editorial_images(article_id,created_at,id);
create table public.editorial_audit (
  id bigint generated always as identity primary key,
  article_id uuid not null references public.editorial_articles(id),
  actor_id uuid not null,
  action text not null check(action in ('created','edited','published','unpublished','archived','image added')),
  revision integer not null,
  created_at timestamptz not null default now()
);
create index editorial_audit_article on public.editorial_audit(article_id,id desc);

do $$
declare relation text;
begin
  foreach relation in array array['editorial_articles','editorial_authors','editorial_images','editorial_audit'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public, anon, authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
    execute format('create policy editorial_owner_read on public.%I for select to authenticated using ((select public.is_owner()))',relation);
  end loop;
end;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('editorial-media','editorial-media',false,4194304,array['image/jpeg','image/png','image/webp']);

create function private.editorial_link(p_url text) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(length(p_url) between 1 and 600 and p_url !~ '[[:cntrl:][:space:]]'
    and position(chr(92) in p_url)=0 and (p_url ~ '^https://[^/?#@]+([/?#].*)?$' or p_url ~ '^/([^/].*)?$'),false)
$$;

-- The stored document is a small JSON tree, never editor HTML.
create function private.editorial_document(p_node jsonb, p_parent text default '', p_depth integer default 0)
returns boolean language plpgsql immutable set search_path='' as $$
declare t text := p_node->>'type';
declare child jsonb;
declare mark jsonb;
declare attr jsonb := p_node->'attrs';
begin
  if p_depth>10 or jsonb_typeof(p_node) is distinct from 'object' or t is null then return false; end if;
  if not (case p_parent
    when '' then t='doc'
    when 'doc' then t in ('paragraph','heading','blockquote','bulletList','orderedList','image')
    when 'blockquote' then t='paragraph'
    when 'bulletList' then t='listItem'
    when 'orderedList' then t='listItem'
    when 'listItem' then t in ('paragraph','bulletList','orderedList')
    else t in ('text','hardBreak') end) then return false; end if;
  if exists(select 1 from jsonb_object_keys(p_node) k where k not in ('type','content','text','marks','attrs')) then return false; end if;
  if p_node ? 'text' and t<>'text' or p_node ? 'marks' and t<>'text' then return false; end if;
  if t='text' then
    if jsonb_typeof(p_node->'text') is distinct from 'string' or length(p_node->>'text')=0 then return false; end if;
    if p_node ? 'marks' then
      if jsonb_typeof(p_node->'marks') is distinct from 'array' or jsonb_array_length(p_node->'marks')>3 then return false; end if;
      for mark in select value from jsonb_array_elements(p_node->'marks') loop
        if jsonb_typeof(mark) is distinct from 'object' or coalesce(mark->>'type','') not in ('bold','italic','link')
           or mark - array['type','attrs'] <> '{}' then return false; end if;
        if mark->>'type'='link' then
          if jsonb_typeof(mark->'attrs') is distinct from 'object' or (mark->'attrs') - 'href' <> '{}'
            or not private.editorial_link(mark->'attrs'->>'href') then return false; end if;
        elsif mark ? 'attrs' then return false;
        end if;
      end loop;
    end if;
  end if;
  if t='image' then
    if jsonb_typeof(attr) is distinct from 'object' or attr - array['src','alt','title'] <> '{}'
      or coalesce(attr->>'src','') !~ '^/media/editorial/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(attr->'alt') is distinct from 'string' or length(btrim(attr->>'alt')) not between 1 and 180
      or (attr ? 'title' and (jsonb_typeof(attr->'title') is distinct from 'string' or length(attr->>'title')>300))
      then return false; end if;
  elsif t='heading' then
    if jsonb_typeof(attr) is distinct from 'object' or attr - 'level' <> '{}' or coalesce(attr->>'level','') not in ('2','3') then return false; end if;
  elsif p_node ? 'attrs' then return false;
  end if;
  if p_node ? 'content' then
    if t in ('image','text','hardBreak') or jsonb_typeof(p_node->'content') is distinct from 'array'
      or jsonb_array_length(p_node->'content')>200 then return false; end if;
    for child in select value from jsonb_array_elements(p_node->'content') loop
      if not private.editorial_document(child,t,p_depth+1) then return false; end if;
    end loop;
  end if;
  return true;
end;
$$;

create function private.editorial_image_ids(p_data jsonb) returns setof uuid
language sql immutable set search_path='' as $$
  select (p_data->>'cover')::uuid where nullif(p_data->>'cover','') is not null
  union
  select split_part(node->'attrs'->>'src','/',4)::uuid
    from jsonb_path_query(p_data->'body','strict $.** ? (@.type == "image")') node
$$;

create function public.editorial_create(p_section text,p_title text) returns uuid
language plpgsql security definer set search_path='' as $$
declare item uuid := gen_random_uuid();
declare short_slug text;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 160 then raise invalid_parameter_value; end if;
  short_slug := trim(both '-' from left(regexp_replace(lower(p_title),'[^a-z0-9]+','-','g'),105));
  insert into public.editorial_articles(id,section,slug,draft)
  values(item,p_section,coalesce(nullif(short_slug,''),'article')||'-'||left(item::text,8),
    jsonb_build_object('title',btrim(p_title),'body','{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,'tags','[]'::jsonb));
  insert into public.editorial_audit(article_id,actor_id,action,revision) values(item,auth.uid(),'created',1);
  return item;
end;
$$;

create function private.editorial_lock(p_id uuid,p_section text,p_revision integer) returns public.editorial_articles
language plpgsql set search_path='' as $$
declare item public.editorial_articles;
begin
  select * into item from public.editorial_articles where id=p_id and section=p_section for update;
  if not found then raise no_data_found; end if;
  if item.revision is distinct from p_revision then raise serialization_failure; end if;
  if item.status='archived' then raise invalid_parameter_value; end if;
  return item;
end;
$$;

create function public.editorial_save(p_id uuid,p_section text,p_revision integer,p_data jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare key text;
declare limit_value integer;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  perform private.editorial_lock(p_id,p_section,p_revision);
  if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>180000 or
    p_data - array['title','excerpt','byline','source','cover','coverAlt','tags','seoTitle','seoDescription','property','body'] <> '{}' then
    raise invalid_parameter_value;
  end if;
  for key,limit_value in select * from (values ('title',160),('excerpt',320),('byline',100),('source',600),('cover',36),
    ('coverAlt',180),('seoTitle',100),('seoDescription',220),('property',160)) fields loop
    if p_data ? key and (jsonb_typeof(p_data->key) is distinct from 'string' or length(p_data->>key)>limit_value) then raise invalid_parameter_value; end if;
  end loop;
  if coalesce(length(btrim(p_data->>'title')),0)=0 or not private.editorial_document(p_data->'body') or
    jsonb_typeof(p_data->'tags') is distinct from 'array' or jsonb_array_length(p_data->'tags')>8 then raise invalid_parameter_value; end if;
  if exists(select 1 from jsonb_array_elements(p_data->'tags') j where jsonb_typeof(j) <> 'string'
    or length(btrim(j#>>'{}')) not between 1 and 30) then raise invalid_parameter_value; end if;
  if (coalesce(p_data->>'source','')<>'' and (p_section<>'news' or not private.editorial_link(p_data->>'source') or p_data->>'source' not like 'https://%'))
    or coalesce(p_data->>'property','') !~ '^([a-z0-9]+(-[a-z0-9]+)*)?$' then raise invalid_parameter_value; end if;
  if exists(select 1 from private.editorial_image_ids(p_data) image
    where not exists(select 1 from public.editorial_images i where i.article_id=p_id and i.id=image)) then raise invalid_parameter_value; end if;
  if p_section='blogs' and length(btrim(p_data->>'byline'))>0 then
    insert into public.editorial_authors(name) values(btrim(p_data->>'byline')) on conflict do nothing;
  end if;
  update public.editorial_articles set draft=p_data,revision=p_revision+1,updated_at=statement_timestamp() where id=p_id;
  insert into public.editorial_audit(article_id,actor_id,action,revision) values(p_id,auth.uid(),'edited',p_revision+1);
  return p_revision+1;
end;
$$;

create function public.editorial_transition(p_id uuid,p_section text,p_revision integer,p_action text) returns integer
language plpgsql security definer set search_path='' as $$
declare item public.editorial_articles;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  item := private.editorial_lock(p_id,p_section,p_revision);
  if p_action='published' then
    if coalesce(length(btrim(item.draft->>'excerpt')),0)=0 or coalesce(length(btrim(item.draft->>'byline')),0)=0
      or not exists(select 1 from jsonb_path_query(item.draft->'body','strict $.** ? (@.type == "text")') node where length(btrim(node->>'text'))>0)
      or (coalesce(item.draft->>'cover','')<>'' and coalesce(length(btrim(item.draft->>'coverAlt')),0)=0) then
      raise invalid_parameter_value using message='Add a summary, byline, article text and a description for any cover image';
    end if;
  elsif p_action='unpublished' and item.status='published' or p_action='archived' then null;
  else raise invalid_parameter_value;
  end if;
  update public.editorial_articles set status=p_action, revision=p_revision+1, updated_at=statement_timestamp(),
    live=case when p_action='published' then draft else live end,
    published_at=case when p_action='published' then coalesce(published_at,statement_timestamp()) else published_at end,
    approved_at=case when p_action='published' then statement_timestamp() end
  where id=p_id;
  insert into public.editorial_audit(article_id,actor_id,action,revision) values(p_id,auth.uid(),p_action,p_revision+1);
  return p_revision+1;
end;
$$;

create function public.editorial_register_image(p_id uuid,p_section text,p_revision integer,p_actor uuid,p_image uuid,p_path text,p_mime text,p_bytes integer)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from private.owners where user_id=p_actor and enabled) then raise insufficient_privilege; end if;
  perform private.editorial_lock(p_id,p_section,p_revision);
  if (select count(*) from public.editorial_images where article_id=p_id)>=40
    or not exists(select 1 from storage.objects where bucket_id='editorial-media' and name=p_path) then raise invalid_parameter_value; end if;
  insert into public.editorial_images(id,article_id,object_path,mime_type,bytes) values(p_image,p_id,p_path,p_mime,p_bytes);
  insert into public.editorial_audit(article_id,actor_id,action,revision) values(p_id,p_actor,'image added',p_revision);
  return p_image;
end;
$$;

create view private.editorial_public with (security_barrier=true) as
select id,section,slug,published_at,approved_at,live
from public.editorial_articles where public.is_public_property(status,approved_at,published_at);

grant select on private.editorial_public to anon,authenticated;

create function public.editorial_list(p_section text,p_q text default '',p_tag text default '',p_page integer default 1)
returns jsonb language sql stable security invoker set search_path='' as $$
  with section as (select * from private.editorial_public where section=p_section),
  filtered as (
    select * from section where
    (p_q='' or strpos(lower(concat_ws(' ',live->>'title',live->>'excerpt',live->>'byline',live->>'tags')),lower(left(p_q,100)))>0)
    and (p_tag='' or exists(select 1 from jsonb_array_elements_text(live->'tags') t where lower(t)=lower(p_tag)))
  ), page as (
    select * from filtered order by published_at desc,slug limit 12 offset ((greatest(1,least(1000,p_page))-1)*12)
  ), tags as (select distinct tag from section cross join lateral jsonb_array_elements_text(live->'tags') tag)
  select jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('slug',slug,'publishedAt',published_at,
    'data',live - array['body','source','seoTitle','seoDescription','property']) order by published_at desc,slug) from page),'[]'),
    'total',(select count(*) from filtered),
    'tags',coalesce((select jsonb_agg(tag order by tag) from (select tag from tags order by tag limit 50) capped),'[]'))
$$;

create function public.editorial_detail(p_section text,p_slug text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('slug',item.slug,'publishedAt',item.published_at,'modifiedAt',item.approved_at,'data',item.live,
    'related',coalesce((select jsonb_agg(related.payload order by related.score desc,related.published_at desc,related.slug) from (
      select jsonb_build_object('slug',candidate.slug,'publishedAt',candidate.published_at,
        'data',candidate.live - array['body','source','seoTitle','seoDescription','property']) payload,
        candidate.slug,candidate.published_at,
        (select count(*) from jsonb_array_elements_text(item.live->'tags') t where candidate.live->'tags' ? t) score
      from private.editorial_public candidate where candidate.section=item.section and candidate.id<>item.id
      order by score desc,candidate.published_at desc,candidate.slug limit 3
    ) related),'[]'))
  from private.editorial_public item where item.section=p_section and item.slug=p_slug
$$;

create view private.editorial_public_images with (security_barrier=true) as
select i.id,i.object_path,i.mime_type
from public.editorial_images i join private.editorial_public a on a.id=i.article_id
where i.id in (select private.editorial_image_ids(a.live));
grant select on private.editorial_public_images to anon,authenticated;

create function public.editorial_public_image(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('object_path',i.object_path,'mime_type',i.mime_type) from private.editorial_public_images i where id=p_id
$$;

create function public.editorial_sitemap() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('section',section,'slug',slug,'modifiedAt',approved_at)),'[]')
  from private.editorial_public
$$;

create function public.editorial_owner(p_section text,p_id uuid default null,p_page integer default 1) returns jsonb
language sql stable security invoker set search_path='' as $$
  select case when not public.is_owner() then null else jsonb_build_object(
    'item',(select jsonb_build_object('id',a.id,'slug',a.slug,'status',a.status,'revision',a.revision,'draft',a.draft)
      from public.editorial_articles a where a.section=p_section and a.id=p_id),
    'items',case when p_id is not null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(a) order by a.updated_at desc,a.id) from (
      select id,slug,draft->>'title' title,status,updated_at from public.editorial_articles where section=p_section
      order by updated_at desc,id limit 25 offset ((greatest(1,least(1000,p_page))-1)*25)
    ) a),'[]') end,
    'total',(select count(*) from public.editorial_articles where section=p_section),
    'authors',case when p_section='blogs' then coalesce((select jsonb_agg(name order by name) from public.editorial_authors),'[]') else '[]'::jsonb end,
    'images',coalesce((select jsonb_agg(id order by created_at,id) from public.editorial_images where article_id=p_id),'[]')
  ) end
$$;

create function public.editorial_owner_image(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('object_path',object_path,'mime_type',mime_type) from public.editorial_images where id=p_id
$$;

revoke all on function private.editorial_link(text),private.editorial_document(jsonb,text,integer),
  private.editorial_image_ids(jsonb),private.editorial_lock(uuid,text,integer) from public,anon,authenticated;
-- The public security-barrier view evaluates this narrow helper for published snapshots.
grant execute on function private.editorial_image_ids(jsonb) to anon,authenticated;
revoke all on function public.editorial_create(text,text),public.editorial_save(uuid,text,integer,jsonb),
  public.editorial_transition(uuid,text,integer,text),public.editorial_register_image(uuid,text,integer,uuid,uuid,text,text,integer),
  public.editorial_list(text,text,text,integer),public.editorial_detail(text,text),public.editorial_public_image(uuid),
  public.editorial_sitemap(),public.editorial_owner(text,uuid,integer),public.editorial_owner_image(uuid) from public,anon,authenticated;
grant execute on function public.editorial_create(text,text),public.editorial_save(uuid,text,integer,jsonb),
  public.editorial_transition(uuid,text,integer,text),public.editorial_owner(text,uuid,integer),public.editorial_owner_image(uuid) to authenticated;
grant execute on function public.editorial_list(text,text,text,integer),public.editorial_detail(text,text),
  public.editorial_public_image(uuid),public.editorial_sitemap() to anon,authenticated;
grant execute on function public.editorial_register_image(uuid,text,integer,uuid,uuid,text,text,integer) to service_role;

commit;
