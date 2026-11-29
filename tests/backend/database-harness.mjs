import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { ids } from './ids.mjs';

const migrations = new URL('../../supabase/migrations/', import.meta.url);

// These are only the Supabase-managed relations and JWT helpers used by the app migrations.
const managedSchema = `
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid; $$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text not null, unique(bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select on storage.objects to anon;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
`;

export async function testDatabase({ phase3 = false } = {}) {
  const db = new PGlite();
  await db.exec(managedSchema);
  for (const file of (await readdir(migrations)).filter((name) => name.endsWith('.sql') && (!phase3 || name.startsWith('20261128'))).sort()) {
    try { await db.exec(await readFile(new URL(file, migrations), 'utf8')); }
    catch (error) { await db.close(); throw new Error(`Migration ${file} failed: ${error.message}`, { cause: error }); }
  }
  return db;
}

export function asRole(db, role, claims, operation) {
  if (!['anon', 'authenticated', 'service_role'].includes(role)) throw new Error('Unknown Data API role.');
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    return operation(tx);
  });
}

export async function seedTestDatabase(db) {
  await db.exec(`
    insert into auth.users values ('${ids.owner}'), ('${ids.outsider}');
    insert into private.owners (user_id) values ('${ids.owner}');
    insert into public.developers (id,name) values ('40000000-0000-4000-8000-000000000001', 'Fixture public developer'),('40000000-0000-4000-8000-000000000002', 'Fixture private developer');
    insert into public.properties (id, slug, title, property_type, transaction_type, locality, kind, possession_status,
      publication_status, approved_at, published_at, featured, price_min_paise, price_max_paise, developer_id) values
    ('${ids.published}','fixture-published','Fixture published home','residential','sale','Fixture locality','apartment','ready','published',now(),now(),true,20000000,25000000,'40000000-0000-4000-8000-000000000001'),
    ('${ids.draft}','fixture-draft','Fixture draft home','residential','sale','Fixture locality','apartment',null,'draft',now(),null,false,null,null,'40000000-0000-4000-8000-000000000002'),
    ('${ids.pending}','fixture-unapproved','Fixture unapproved home','residential','sale','Fixture locality','apartment',null,'published',null,now(),true,null,null,null),
    ('${ids.scheduled}','fixture-scheduled','Fixture scheduled home','residential','sale','Fixture locality','apartment',null,'published',now(),now()+interval '1 day',false,null,null,null);
    update public.properties set neighbourhood = 'Fixture neighbourhood', amenities = array['Fixture lift'], rera_number = 'Fixture registration'
      where id = '${ids.published}';
    insert into public.property_private_details (property_id, street_address, latitude, longitude, seller_name, seller_phone, seller_email,
      negotiation_notes, internal_comments, follow_up_notes, internal_specifications, internal_metadata)
    values ('${ids.published}', 'Private fixture address', 18.512345, 73.856789, 'Private fixture seller', '0000000001',
      'private-seller@example.test', 'Private fixture negotiation', 'Private fixture comment', 'Private fixture follow-up',
      '{"nested":{"note":"Private fixture specification"}}', '{"Private fixture metadata":true}');
    insert into public.property_configurations(property_id,label,bhk,carpet_sq_ft) values
      ('${ids.published}','Fixture two BHK',2,760),('${ids.published}','Fixture three BHK',3,1010),('${ids.draft}','Fixture private configuration',2,777);
    insert into public.property_media (id,property_id,kind,object_path,mime_type,bytes,label,approved,is_cover) values
      ('${ids.cover}','${ids.published}','photo','${ids.published}/photo/${ids.cover}.webp','image/webp',20,'Fixture public photo',true,true),
      ('${ids.draftMedia}','${ids.draft}','photo','${ids.draft}/photo/${ids.draftMedia}.webp','image/webp',20,'Fixture private photo',true,true),
      ('${ids.unapprovedMedia}','${ids.published}','brochure','${ids.published}/brochure/${ids.unapprovedMedia}.pdf','application/pdf',20,'Fixture unapproved brochure',false,false);
    insert into storage.objects (bucket_id,name) select 'property-media', object_path from public.property_media;
    insert into public.enquiries (property_id, customer_name, phone, message) values ('${ids.published}','Fixture customer','0000000000','Fixture enquiry');
    insert into public.enquiry_activities (enquiry_id,actor_id,note) select id,'${ids.owner}','Fixture note' from public.enquiries;
  `);
}
