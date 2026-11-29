import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { asRole, seedTestDatabase, testDatabase } from './database-harness.mjs';
import { ids } from './ids.mjs';

let db;
before(async () => { db = await testDatabase({ phase3: true }); await seedTestDatabase(db); });
after(async () => { if (db) await db.close(); });

const owner = { sub: ids.owner, aal: 'aal2' };
const firstFactor = { sub: ids.owner, aal: 'aal1' };
const ordinary = { sub: ids.outsider, aal: 'aal2' };
const queryAs = (role, claims, sql, args) => asRole(db, role, claims, (tx) => tx.query(sql, args));
const denied = { code: '42501' };

test('only verified owners can read base tables and private listing details', async () => {
  const tables = { properties: 4, developers: 2, property_configurations: 3, property_media: 3, property_private_details: 1, enquiries: 1, enquiry_activities: 1 };
  for (const [table, count] of Object.entries(tables)) {
    const statement = `select * from public.${table}`;
    await assert.rejects(queryAs('anon', {}, statement), denied);
    for (const claims of [ordinary, firstFactor]) assert.deepEqual((await queryAs('authenticated', claims, statement)).rows, []);
    assert.equal((await queryAs('authenticated', owner, statement)).rows.length, count);
  }
  for (const claims of [ordinary, firstFactor, owner]) await assert.rejects(queryAs('authenticated', claims, 'select * from private.owners'), denied);
  for (const [role, claims] of [['anon', {}], ['authenticated', ordinary], ['authenticated', firstFactor], ['authenticated', owner]]) {
    assert.deepEqual((await queryAs(role, claims, 'select slug from private.catalogue_properties')).rows, [{ slug: 'fixture-published' }]);
    assert.equal((await queryAs(role, claims, 'select id from private.catalogue_configurations')).rows.length, 2);
    assert.deepEqual((await queryAs(role, claims, 'select id from private.catalogue_media')).rows, [{ id: ids.cover }]);
    await assert.rejects(queryAs(role, claims, "update private.catalogue_properties set title = 'No write'"), denied);
  }
});

test('membership and MFA both gate database writes, and revocation takes effect immediately', async () => {
  const insert = `insert into public.properties(slug,title,property_type,transaction_type,locality)
    values ('fixture-new','Fixture new','commercial','lease','Fixture locality') returning id`;
  await assert.rejects(queryAs('anon', {}, insert), denied);
  await assert.rejects(queryAs('authenticated', ordinary, insert), denied);
  await assert.rejects(queryAs('authenticated', firstFactor, insert), denied);
  await assert.rejects(queryAs('authenticated', firstFactor, 'insert into public.enquiries (customer_name, phone, message) values (\'Fixture\', \'0000000\', \'Fixture\')'), denied);
  assert.deepEqual((await queryAs('authenticated', firstFactor, 'select public.has_owner_membership() as member, public.is_owner() as owner')).rows, [{ member: true, owner: false }]);
  const { rows: [{ id }] } = await queryAs('authenticated', owner, insert);
  const hiddenUpdate = await queryAs('authenticated', ordinary, "update public.properties set title = 'Hidden update' where id = $1 returning id", [id]);
  assert.equal(hiddenUpdate.rows.length, 0);
  assert.equal((await queryAs('authenticated', ordinary, 'delete from public.properties where id = $1 returning id', [id])).rows.length, 0);
  const updated = await queryAs('authenticated', owner, "update public.properties set title = 'Fixture changed', publication_status = 'published', approved_at = now(), published_at = now() where id = $1 returning updated_at, created_at", [id]);
  assert.ok(updated.rows[0].updated_at >= updated.rows[0].created_at);
  assert.equal((await queryAs('anon', {}, 'select title from private.catalogue_properties where id = $1', [id])).rows[0].title, 'Fixture changed');
  assert.equal((await queryAs('authenticated', owner, 'delete from public.properties where id = $1 returning id', [id])).rows.length, 1);

  await db.query('update private.owners set enabled = false where user_id = $1', [ids.owner]);
  try {
    assert.equal((await queryAs('authenticated', owner, 'select public.is_owner() as value')).rows[0].value, false);
    assert.deepEqual((await queryAs('authenticated', owner, 'select street_address from public.property_private_details')).rows, []);
    await assert.rejects(queryAs('authenticated', owner, insert), denied);
  } finally { await db.query('update private.owners set enabled = true where user_id = $1', [ids.owner]); }
});

test('catalogue queries filter, paginate and never return private records, even for owners', async () => {
  const rpc = async (sql, values, role = 'anon', claims = {}) => (await queryAs(role, claims, sql, values)).rows[0].value;
  const first = await rpc("select public.catalogue_search(p_q => 'fixture home', p_scope_type => 'residential', p_bhk => 2, p_max_area => 800, p_min_paise => 24000000) as value");
  assert.equal(first.total, 1);
  assert.equal(first.items[0].slug, 'fixture-published');
  assert.equal(first.items[0].cover.src, `/media/${ids.cover}`);
  assert.equal((await rpc('select public.catalogue_search(p_bhk => 2, p_min_area => 900) as value')).total, 0);
  assert.equal((await rpc('select public.catalogue_search(p_max_paise => 10000000) as value')).total, 0);
  assert.equal((await rpc("select public.catalogue_search(p_type => 'commercial', p_scope_type => 'residential') as value")).total, 0);
  assert.equal((await rpc('select public.catalogue_search(p_featured => true) as value')).total, 1);
  assert.equal((await rpc('select public.catalogue_search() as value', [], 'authenticated', owner)).total, 1);
  for (const slug of ['fixture-draft', 'fixture-unapproved', 'fixture-scheduled']) {
    assert.equal(await rpc('select public.catalogue_detail($1) as value', [slug]), null);
    assert.equal(await rpc('select public.catalogue_detail($1) as value', [slug], 'authenticated', owner), null);
  }
  const property = await rpc("select public.catalogue_detail('fixture-published') as value");
  assert.equal(property.reraNumber, 'Fixture registration');
  assert.equal(property.neighbourhood, 'Fixture neighbourhood');
  assert.equal(property.gallery.length, 1);
  assert.deepEqual(property.brochures, []);

  await db.exec(`insert into public.properties(slug,title,property_type,transaction_type,locality,publication_status,approved_at,published_at,price_min_paise)
    select 'fixture-page-'||i, 'Fixture pagination '||i, 'residential','sale','Fixture locality','published',now(),now(),i*100000 from generate_series(1,10) i;
    insert into public.properties(slug,title,property_type,transaction_type,locality,publication_status,approved_at,published_at)
    values ('fixture-price-missing','Fixture pagination unpriced','residential','sale','Fixture locality','published',now(),now());`);
  try {
    const asc = await rpc("select public.catalogue_search(p_q => 'pagination', p_sort => 'price-asc') as value");
    assert.equal(asc.total, 11);
    assert.equal(asc.scopeTotal, 12);
    assert.equal(asc.items.length, 9);
    assert.equal(asc.items[0].slug, 'fixture-page-1');
    const desc = await rpc("select public.catalogue_search(p_q => 'pagination', p_sort => 'price-desc') as value");
    assert.equal(desc.items[0].slug, 'fixture-page-10');
    const last = await rpc("select public.catalogue_search(p_q => 'pagination', p_sort => 'price-asc', p_page => 999) as value");
    assert.equal(last.page, 2);
    assert.deepEqual(last.items.map(({ slug }) => slug), ['fixture-page-10', 'fixture-price-missing']);
    const related = await rpc("select public.catalogue_related('fixture-published') as value");
    assert.equal(related.length, 3);
    assert.ok(related.every(({ slug }) => slug.startsWith('fixture-page-')));
  } finally { await db.exec("delete from public.properties where slug like 'fixture-page-%' or slug = 'fixture-price-missing'"); }
});

test('public RPCs use fixed field lists and location disclosure requires an explicit copy', async () => {
  const expectedSummary = ['category', 'city', 'configurations', 'cover', 'kind', 'locality', 'neighbourhood', 'possession', 'price', 'slug', 'title', 'transaction', 'type'];
  const read = async (claims = {}) => (await queryAs(claims.sub ? 'authenticated' : 'anon', claims, "select catalogue_detail('fixture-published') as detail, catalogue_search(p_q => 'fixture neighbourhood') as results")).rows[0];
  for (const claims of [{}, ordinary, firstFactor, owner]) {
    const { detail, results } = await read(claims);
    assert.equal(results.total, 1);
    assert.deepEqual(Object.keys(results.items[0]).sort(), expectedSummary.sort());
    assert.deepEqual(Object.keys(detail).sort(), [...expectedSummary, 'amenities', 'brochures', 'documents', 'floorPlans', 'gallery', 'reraNumber'].sort());
    assert.doesNotMatch(JSON.stringify({ detail, results }), /Private fixture|private-seller|18\.512345|73\.856789|object_path/);
  }
  for (const claims of [ordinary, firstFactor]) {
    assert.equal((await queryAs('authenticated', claims, "update public.property_private_details set negotiation_notes='No write' returning property_id")).rows.length, 0);
    assert.equal((await queryAs('authenticated', claims, "update public.properties set public_address='No write' returning id")).rows.length, 0);
  }
  await queryAs('authenticated', owner, "update public.properties set public_location_label='Fixture public location' where id=$1", [ids.published]);
  assert.equal((await read()).detail.locationLabel, 'Fixture public location');
  assert.equal((await read()).detail.address, undefined);
  await queryAs('authenticated', owner, "update public.properties set public_address='Fixture approved address' where id=$1", [ids.published]);
  await queryAs('authenticated', owner, "update public.property_private_details set street_address='Private fixture changed address' where property_id=$1", [ids.published]);
  assert.equal((await read()).detail.address, 'Fixture approved address');

  await db.exec(`insert into public.properties(slug,title,property_type,transaction_type,locality,publication_status,approved_at,published_at)
    values ('fixture-related-allowlist','Fixture related source','residential','sale','Fixture locality','published',now(),now())`);
  try {
    const [{ items }] = (await queryAs('anon', {}, "select catalogue_related('fixture-related-allowlist') as items")).rows;
    assert.equal(items.length, 1);
    assert.deepEqual(Object.keys(items[0]).sort(), expectedSummary);
    assert.doesNotMatch(JSON.stringify(items), /Private fixture|Fixture approved address|Fixture public location|object_path/);
  } finally { await db.exec("delete from public.properties where slug='fixture-related-allowlist'"); }

  await queryAs('authenticated', owner, 'update public.properties set public_address=null, public_location_label=null where id=$1', [ids.published]);
  const { detail } = await read();
  assert.equal(detail.address, undefined);
  assert.equal(detail.locationLabel, undefined);
});

test('only the membership check is a definer function and projections use security barriers', async () => {
  const functions = (await db.query(`select n.nspname || '.' || p.proname as name, p.prosecdef as definer,
    has_function_privilege('anon',p.oid,'EXECUTE') as anon, has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') order by 1`)).rows;
  assert.equal(functions.length, 10);
  assert.deepEqual(functions.filter(({ definer }) => definer).map(({ name }) => name), ['public.has_owner_membership']);
  for (const { name, anon, authenticated } of functions) {
    assert.equal(anon, !['public.has_owner_membership', 'public.is_owner', 'private.touch_updated_at'].includes(name));
    assert.equal(authenticated, name !== 'private.touch_updated_at');
  }
  const projections = (await db.query("select reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='v' and n.nspname='private'")).rows;
  assert.equal(projections.length, 3);
  assert.ok(projections.every(({ reloptions }) => reloptions.includes('security_barrier=true')));
});

test('storage policies enforce linkage, publication, owner assurance and private defaults', async () => {
  const { rows: [bucket] } = await db.query("select * from storage.buckets where id = 'property-media'");
  assert.equal(bucket.public, false);
  assert.equal(Number(bucket.file_size_limit), 4194304);
  assert.deepEqual(bucket.allowed_mime_types, ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
  const select = 'select name from storage.objects';
  const list = (role, claims) => queryAs(role, claims, select);
  assert.deepEqual((await list('anon', {})).rows, [{ name: `${ids.published}/photo/${ids.cover}.webp` }]);
  assert.equal((await list('authenticated', ordinary)).rows.length, 1);
  assert.equal((await list('authenticated', owner)).rows.length, 3);
  const lookup = async (role, claims, id) => (await queryAs(role, claims, 'select catalogue_media($1) as media', [id])).rows[0].media;
  for (const [role, claims] of [['anon', {}], ['authenticated', ordinary], ['authenticated', firstFactor], ['authenticated', owner]]) {
    assert.deepEqual(await lookup(role, claims, ids.cover), { object_path: `${ids.published}/photo/${ids.cover}.webp`, mime_type: 'image/webp', kind: 'photo' });
    assert.equal(await lookup(role, claims, ids.draftMedia), null);
    assert.equal(await lookup(role, claims, ids.unapprovedMedia), null);
  }
  await queryAs('authenticated', owner, 'update public.property_media set approved=true where id=$1', [ids.unapprovedMedia]);
  assert.equal((await lookup('anon', {}, ids.unapprovedMedia)).mime_type, 'application/pdf');
  const [{ detail }] = (await queryAs('anon', {}, "select catalogue_detail('fixture-published') as detail")).rows;
  assert.deepEqual(detail.brochures, [{ href: `/media/${ids.unapprovedMedia}`, label: 'Fixture unapproved brochure', format: 'PDF' }]);
  await queryAs('authenticated', owner, 'update public.property_media set approved=false where id=$1', [ids.unapprovedMedia]);
  assert.equal(await lookup('anon', {}, ids.unapprovedMedia), null);

  for (const claims of [ordinary, firstFactor]) {
    assert.equal((await queryAs('authenticated', claims, 'delete from storage.objects returning name')).rows.length, 0);
    assert.equal((await queryAs('authenticated', claims, 'update public.property_media set approved=true returning id')).rows.length, 0);
  }

  const insert = "insert into storage.objects (bucket_id,name) values ('property-media',$1) returning id";
  const path = `${ids.draft}/floor-plan/30000000-0000-4000-8000-000000000004.pdf`;
  await assert.rejects(queryAs('authenticated', firstFactor, insert, [path]), denied);
  await assert.rejects(queryAs('authenticated', ordinary, insert, [path]), denied);
  await assert.rejects(queryAs('authenticated', owner, insert, [path.replace('pdf', 'exe')]), denied);
  await assert.rejects(queryAs('authenticated', owner, insert, [path.replace(ids.draft, ids.owner)]), denied);
  assert.equal((await queryAs('authenticated', owner, insert, [path])).rows.length, 1);
  assert.equal((await list('anon', {})).rows.length, 1);
  await queryAs('authenticated', owner, 'delete from storage.objects where name = $1', [path]);

  await queryAs('authenticated', owner, "update public.properties set publication_status = 'unpublished' where id = $1", [ids.published]);
  try {
    assert.equal((await list('anon', {})).rows.length, 0);
    assert.equal((await queryAs('anon', {}, 'select id from private.catalogue_media')).rows.length, 0);
    assert.equal(await lookup('anon', {}, ids.cover), null);
  } finally { await queryAs('authenticated', owner, "update public.properties set publication_status = 'published' where id = $1", [ids.published]); }
});
