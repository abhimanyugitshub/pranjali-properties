import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { totp } from './totp.mjs';

test('local Supabase enforces Phase 4 Auth, workflow and private Storage through its real APIs', { timeout: 90_000 }, async () => {
  const { TEST_SUPABASE_URL, TEST_SUPABASE_PUBLISHABLE_KEY, TEST_SUPABASE_ADMIN_KEY,
    TEST_SUPABASE_CONFIRM_DISPOSABLE, TEST_SUPABASE_CLI } = process.env;
  assert.equal(TEST_SUPABASE_CONFIRM_DISPOSABLE, '1', 'Use the disposable local Supabase project described in DEPLOYMENT.md.');
  assert.ok(TEST_SUPABASE_URL && TEST_SUPABASE_PUBLISHABLE_KEY && TEST_SUPABASE_ADMIN_KEY, 'Set the three local TEST_SUPABASE connection variables.');
  const url = new URL(TEST_SUPABASE_URL);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname) && url.port === '54321' && url.href === url.origin + '/');

  const makeClient = (key = TEST_SUPABASE_PUBLISHABLE_KEY) => createClient(url.origin, key, {
    auth: { persistSession:false,autoRefreshToken:false,detectSessionInUrl:false },
  });
  const anon = makeClient();
  const outsider = makeClient();
  const owner = makeClient();
  const admin = makeClient(TEST_SUPABASE_ADMIN_KEY);
  const suffix = randomUUID();
  const password = suffix + '!Aa';
  const bucket = 'property-media';
  const users = [];
  let id, path;

  function success(result, operation) {
    assert.ifError(result.error && new Error(operation + ' failed with ' + (result.error.code ?? result.error.name ?? 'unknown error')));
    return result.data;
  }

  function localSql(sql) {
    const command = TEST_SUPABASE_CLI || 'docker';
    const args = TEST_SUPABASE_CLI ? ['db','query','--local','--yes',sql] :
      ['exec','-i','supabase_db_pranjali-properties','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-c',sql];
    const result = spawnSync(command,args,{ encoding:'utf8',windowsHide:true });
    assert.equal(result.status,0,'The disposable local PostgreSQL fixture operation failed.');
  }

  async function provision(tag) {
    const email = 'fixture-' + tag + '-' + suffix + '@example.test';
    const { user } = success(await admin.auth.admin.createUser({ email,password,email_confirm:true }), 'Fixture user');
    assert.match(user.id, /^[0-9a-f-]{36}$/i);
    users.push(user.id);
    return { email,id:user.id };
  }

  try {
    const ownerUser = await provision('owner');
    const outsiderUser = await provision('outsider');
    localSql("insert into private.owners(user_id) values ('" + ownerUser.id + "')");
    const signup = await anon.auth.signUp({ email:'fixture-public-' + suffix + '@example.test',password });
    if (!signup.error && signup.data.user) users.push(signup.data.user.id);
    assert.ok(signup.error);
    success(await owner.auth.signInWithPassword({ email:ownerUser.email,password }), 'Fixture owner sign in');
    success(await outsider.auth.signInWithPassword({ email:outsiderUser.email,password }), 'Outsider sign in');
    const create = { p_title:'Fixture live listing', p_type:'residential', p_transaction:'sale', p_locality:'Fixture locality' };
    assert.equal(success(await owner.rpc('has_owner_membership'),'Owner membership'),true);
    assert.ok((await owner.rpc('admin_create_property',create)).error);
    assert.ok((await outsider.rpc('admin_create_property',create)).error);
    assert.ok((await anon.rpc('admin_create_property',create)).error);

    const mfa = success(await owner.auth.mfa.enroll({ factorType:'totp' }), 'TOTP enrolment');
    success(await owner.auth.mfa.challengeAndVerify({ factorId:mfa.id,code:totp(mfa.totp.secret) }), 'TOTP verification');
    assert.equal(success(await owner.rpc('is_owner'),'MFA owner check'),true);
    id = success(await owner.rpc('admin_create_property',create), 'Create draft');
    const { slug,copy } = success(await owner.rpc('admin_working_copy',{p_id:id}),'Read draft');
    const overview = success(await owner.from('properties')
      .select('id,property_working_copies(listing,dirty,updated_at)', { count:'exact' })
      .order('property_working_copies(updated_at)', { ascending:false }).order('updated_at', { ascending:false })
      .order('id').range(0,19), 'Read the owner overview');
    assert.ok(overview.some((listing) => listing.id === id));
    assert.equal(success(await outsider.rpc('admin_working_copy',{p_id:id}),'Outsider draft lookup'),null);
    assert.equal(success(await anon.rpc('catalogue_detail',{p_slug:slug}),'Anonymous draft lookup'),null);
    assert.ok((await owner.from('properties').update({title:'Bypass'}).eq('id',id)).error);
    assert.ok((await anon.from('property_private_details').select('street_address')).error);
    assert.deepEqual(success(await outsider.from('enquiries').select('id'),'Outsider enquiries'),[]);

    const photoId = randomUUID();
    path = id + '/photo/' + photoId + '.webp';
    const asset = await readFile(new URL('../../public/images/pranjali-logo.webp', import.meta.url));
    assert.ok((await outsider.storage.from(bucket).upload(path,asset,{contentType:'image/webp'})).error);
    assert.ok((await owner.storage.from(bucket).upload(path,asset,{contentType:'image/webp'})).error);
    assert.ok((await owner.storage.from(bucket).createSignedUploadUrl(path)).error);
    success(await admin.storage.from(bucket).upload(path,asset,{contentType:'image/webp'}),'Server uploads file');
    const receipt = { p_id:id,p_revision:1,p_actor:ownerUser.id,p_media_id:photoId,p_kind:'photo',
      p_path:path,p_label:'Fixture photo',p_mime:'image/webp',p_bytes:asset.length };
    assert.ok((await owner.rpc('admin_register_media',receipt)).error);
    assert.equal(success(await admin.rpc('admin_register_media',receipt),'Server attaches file'),2);
    assert.ok((await owner.storage.from(bucket).createSignedUrl(path,3600)).error);
    const write = { p_id:id,p_revision:2,p_listing:{...copy.listing,public_address:'Fixture approved address'},p_configurations:[],
      p_media:[{id:photoId,approved:true,is_cover:true}],
      p_private:{street_address:'Fixture protected street',latitude:18.512345,longitude:73.856789} };
    assert.equal(success(await owner.rpc('admin_save_property',write),'Save draft'),3);
    assert.equal((await owner.rpc('admin_save_property',write)).error?.code,'40001');
    const publish = { p_id:id,p_revision:3,p_action:'published',p_confirm_location:false };
    assert.ok((await owner.rpc('admin_property_transition',publish)).error);
    assert.equal(success(await owner.rpc('admin_property_transition',{...publish,p_confirm_location:true}),'Publish after review'),4);
    const live = success(await anon.rpc('catalogue_detail',{p_slug:slug}),'Read live');
    assert.equal(live.address,'Fixture approved address');
    assert.doesNotMatch(JSON.stringify(live),/Fixture protected|18\.512345|73\.856789|object_path/);
    assert.equal(success(await anon.rpc('catalogue_media',{p_id:photoId}),'Read public media receipt').object_path,path);
    assert.ok((await anon.storage.from(bucket).download(path)).error);
    assert.ok((await anon.storage.from(bucket).createSignedUrl(path,3600)).error);
    const stored = success(await admin.storage.from(bucket).download(path),'Server delivers validated media');
    assert.deepEqual(Buffer.from(await stored.arrayBuffer()),asset);
    assert.equal(success(await owner.rpc('admin_property_transition',{...publish,p_revision:4,p_action:'unpublished'}),'Unpublish'),5);
    assert.equal(success(await anon.rpc('catalogue_media',{p_id:photoId}),'Media after withdrawal'),null);
    assert.equal(success(await anon.rpc('catalogue_detail',{p_slug:slug}),'Listing after withdrawal'),null);
  } finally {
    if (path) await admin.storage.from(bucket).remove([path]);
    if (id) {
      localSql("delete from public.property_audit where property_id='" + id + "'");
      localSql("delete from public.properties where id='" + id + "'");
    }
    for (const uid of users) await admin.auth.admin.deleteUser(uid);
  }
});
