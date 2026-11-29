import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { asRole, testDatabase } from './database-harness.mjs';

const first = '10000000-0000-4000-8000-000000000001';
const second = '10000000-0000-4000-8000-000000000002';
const outsider = '10000000-0000-4000-8000-000000000003';
const verified = { sub: first, aal: 'aal2' };
const alternate = { sub: second, aal: 'aal2' };
const ordinary = { sub: outsider, aal: 'aal2' };
const firstFactor = { sub: first, aal: 'aal1' };
const denied = { code: '42501' };
let db;

before(async () => {
  db = await testDatabase();
  await db.query('insert into auth.users values ($1),($2),($3)', [first,second,outsider]);
  await db.query('insert into private.owners(user_id) values ($1),($2)', [first,second]);
});
after(async () => { await db?.close(); });

const query = (sql, args, claims = verified, role = 'authenticated') => asRole(db, role, claims, (tx) => tx.query(sql,args));
const run = async (...args) => (await query(...args)).rows[0]?.value;
const create = "select admin_create_property('Fixture listing','residential','sale','Fixture locality') as value";
const read = (id,claims) => run('select admin_working_copy($1) as value',[id],claims);
const change = (id,rev,action,confirm = false,claims) => run('select admin_property_transition($1,$2,$3,$4) as value',[id,rev,action,confirm],claims);
const write = (id, rev, listing, configurations=[], media=[], details={}, claims) => run(
  'select admin_save_property($1,$2,$3::jsonb,$4::jsonb,$5::jsonb,$6::jsonb) as value',
  [id,rev,...[listing,configurations,media,details].map((item) => JSON.stringify(item))],claims);
const publicDetail = (slug) => run('select catalogue_detail($1) as value',[slug],{},'anon');

test('owners must use workflow RPCs and membership and MFA are enforced for each access boundary', async () => {
  const id = await run(create);
  assert.equal(await read(id,firstFactor),null);
  assert.equal(await read(id,ordinary),null);
  await assert.rejects(run('select admin_working_copy($1)',[id],{},'anon'),denied);
  for (const claims of [ordinary, firstFactor]) {
    await assert.rejects(run(create,[],claims),denied);
    await assert.rejects(write(id,1,{},[],[],{},claims),denied);
    await assert.rejects(change(id,1,'published',true,claims),denied);
  }
  for (const table of ['properties','property_private_details','property_configurations','property_media','property_working_copies','property_audit']) {
    await assert.rejects(query('delete from public.' + table),denied);
  }
  const expected = ['property_audit','property_working_copies'];
  const tables = await db.query("select relname from pg_class where relname=any($1) and relrowsecurity order by relname",[expected]);
  assert.deepEqual(tables.rows.map(({relname})=>relname),expected);
  await db.query('update private.owners set enabled=false where user_id=$1',[first]);
  try {
    assert.equal(await read(id),null);
    await assert.rejects(change(id,1,'published'),denied);
  } finally {
    await db.query('update private.owners set enabled=true where user_id=$1',[first]);
  }
});

test('a late publication failure rolls back all live changes and stale edits by a second owner fail', async () => {
  const id = await run(create);
  const { slug,copy } = await read(id);
  const config = { label:'Fixture layout',bhk:2 };
  const details = { street_address:'Private fixture street', latitude:18.512345, longitude:73.856789, negotiation_notes:'Private fixture negotiation' };
  assert.equal(await publicDetail(slug),null);
  assert.equal(await write(id,1,copy.listing,[config],[],details),2);
  assert.equal(await change(id,2,'published'),3);
  const fields = { ...copy.listing,title:'Fixture revised title',public_address:'Fixture approved public address' };
  const invalid = [{...config,label:''}];
  const concurrent = await Promise.allSettled([
    write(id,3,fields,invalid,[],details),
    write(id,3,fields,invalid,[],details,alternate),
  ]);
  assert.equal(concurrent.filter(({status}) => status==='fulfilled').length,1);
  assert.equal(concurrent.find(({status}) => status==='rejected').reason.code,'40001');
  await assert.rejects(change(id,4,'published'),{code:'22023'});
  await assert.rejects(change(id,4,'published',true),{code:'23514'});
  const original = await publicDetail(slug);
  assert.equal(original.title,copy.listing.title);
  assert.equal(original.configurations[0].label,config.label);
  assert.equal(original.address,undefined);
  assert.equal(await write(id,4,fields,[config],[],details,alternate),5);
  await assert.rejects(change(id,4,'published',true),{code:'40001'});
  assert.equal(await change(id,5,'published',true,alternate),6);
  const live = await publicDetail(slug);
  assert.equal(live.title,fields.title);
  assert.equal(live.address,fields.public_address);
  assert.doesNotMatch(JSON.stringify(live),/Private fixture|18\.512345|73\.856789/);
  assert.equal(await change(id,6,'unpublished'),7);
  assert.equal(await publicDetail(slug),null);
  assert.equal(await change(id,7,'archived'),8);
  await assert.rejects(write(id,8,fields),{code:'22023'});
  const history = (await query('select * from property_audit where property_id=$1 order by id',[id])).rows;
  assert.deepEqual(history.map(({action}) => action),['created','edited','published','edited','edited','published','unpublished','archived']);
  assert.equal(history[4].actor_id,second);
  assert.doesNotMatch(JSON.stringify(history),/Private fixture|Fixture revised title/);
  assert.deepEqual((await query('select * from property_audit',[],ordinary)).rows,[]);
  await assert.rejects(query('select * from property_working_copies',[],{},'anon'),denied);
});

test('validated media is scoped to its listing and retirement is applied on publication', async () => {
  const id = await run(create);
  const other = await run(create);
  const { copy } = await read(id);
  const mediaId = '30000000-0000-4000-8000-000000000005';
  const path = id + '/photo/' + mediaId + '.webp';
  const storageInsert = "insert into storage.objects(bucket_id,name) values ('property-media',$1)";
  const receipt = 'select admin_register_media($1,$2,$3,$4,$5,$6,$7,$8,$9) as value';
  const args = [id,1,first,mediaId,'photo',path,'Fixture photo','image/webp',20];
  const media = () => run('select catalogue_media($1) as value',[mediaId],{},'anon');
  await assert.rejects(query(storageInsert,[path]),denied);
  await assert.rejects(run(receipt,args),denied);
  await assert.rejects(run(receipt,args,{},'service_role'),{code:'22023'});
  await query(storageInsert,[path],{},'service_role');
  await assert.rejects(run(receipt,[...args.slice(0,2),outsider,...args.slice(3)],{},'service_role'),denied);
  assert.equal(await run(receipt,args,{},'service_role'),2);
  assert.equal(await media(),null);
  assert.equal((await query('delete from storage.objects where name=$1 returning name',[path])).rows.length,0);
  const approved = [{id:mediaId,approved:true,is_cover:true}];
  await assert.rejects(write(other,1,copy.listing,[],approved),{code:'22023'});
  assert.equal(await write(id,2,copy.listing,[],approved),3);
  assert.equal(await media(),null);
  assert.equal(await change(id,3,'published'),4);
  assert.equal((await media()).object_path,path);
  assert.equal((await query('select name from storage.objects where name=$1',[path],{},'anon')).rows.length,0);
  assert.equal((await query('select name from storage.objects where name=$1',[path])).rows.length,0);
  assert.equal(await write(id,4,copy.listing),5);
  assert.equal((await media()).object_path,path);
  assert.equal((await query('select name from storage.objects where name=$1',[path],{},'anon')).rows.length,0);
  assert.equal((await query('select name from storage.objects where name=$1',[path])).rows.length,0);
  assert.equal(await change(id,5,'published'),6);
  assert.equal(await media(),null);
  assert.equal((await query('select name from storage.objects where name=$1',[path],{},'anon')).rows.length,0);
  assert.equal(await run('select retired_at is not null as value from property_media where id=$1',[mediaId]),true);
});
