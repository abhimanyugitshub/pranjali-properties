import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { asRole, testDatabase } from './database-harness.mjs';
import { ids } from './ids.mjs';

let db;
const owner = { sub: ids.owner, aal: 'aal2' };
const outsider = { sub: ids.outsider, aal: 'aal2' };
const firstFactor = { sub: ids.owner, aal: 'aal1' };
const role = (roleName, claims, sql, args = []) => asRole(db, roleName, claims, (tx) => tx.query(sql, args));
const rpc = async (name, args = [], claims = owner, roleName = 'authenticated') =>
  (await role(roleName, claims, 'select public.' + name + '(' + args.map((_, i) => '$' + (i + 1)).join(',') + ') as value', args)).rows[0].value;
const visitor = (name, args = []) => rpc(name, args, {}, 'anon');
const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const article = (title, extra = {}) => ({
  title, excerpt: 'Fixture editorial summary', byline: 'Fixture author', tags: ['Pune'],
  body: { type:'doc', content:[paragraph('Fixture content')] }, ...extra,
});

before(async () => {
  db = await testDatabase();
  await db.query('insert into auth.users values ($1),($2)',[ids.owner,ids.outsider]);
  await db.query('insert into private.owners(user_id) values ($1)',[ids.owner]);
});
after(async () => { await db?.close(); });

test('editorial workflows are isolated by section, revision and current MFA owner access', async () => {
  const denied = {code:'42501'};
  await assert.rejects(visitor('editorial_create',['news','Forbidden']),denied);
  for (const claims of [outsider,firstFactor]) {
    await assert.rejects(rpc('editorial_create',['news','Forbidden'],claims),denied);
    assert.equal(await rpc('editorial_owner',['news'],claims),null);
  }
  for (const section of ['news','blogs']) {
    const other = section === 'news' ? 'blogs' : 'news';
    const id = await rpc('editorial_create',[section,'Fixture ' + section]);
    const draft = (await rpc('editorial_owner',[section,id])).item;
    assert.equal(draft.status,'draft');
    assert.equal((await rpc('editorial_owner',[other,id])).item,null);
    assert.equal(await visitor('editorial_detail',[section,draft.slug]),null);
    await assert.rejects(visitor('editorial_owner',[section,id]),denied);
    await assert.rejects(rpc('editorial_save',[id,section,1,article('Forbidden')],outsider),denied);
    await assert.rejects(rpc('editorial_transition',[id,section,1,'published'],firstFactor),denied);
    await assert.rejects(rpc('editorial_save',[id,other,1,article('Wrong section')]),{code:'P0002'});
    await assert.rejects(rpc('editorial_transition',[id,section,1,'published']),{code:'22023'});
    await assert.rejects(role('authenticated',owner,"update public.editorial_articles set status='archived'"),denied);
    await assert.rejects(role('anon',{},'select draft from public.editorial_articles'),denied);

    const original = article('Fixture ' + section + ' published', section==='news' ? { source:'https://example.test/article' } : {});
    assert.equal(await rpc('editorial_save',[id,section,1,original]),2);
    assert.equal(await rpc('editorial_transition',[id,section,2,'published']),3);
    assert.equal((await visitor('editorial_detail',[section,draft.slug])).data.title,original.title);
    assert.equal((await visitor('editorial_list',[section,'fixture','pune'])).total,1);
    assert.equal((await visitor('editorial_list',[section,'fixture','other'])).total,0);
    assert.ok((await visitor('editorial_sitemap')).some((row) => row.slug===draft.slug));
    assert.equal(await visitor('editorial_detail',[other,draft.slug]),null);
    assert.equal(await rpc('editorial_save',[id,section,3,article('Fixture draft edit')]),4);
    assert.equal((await visitor('editorial_detail',[section,draft.slug])).data.title,original.title);
    await assert.rejects(rpc('editorial_transition',[id,section,3,'published']),{code:'40001'});
    await rpc('editorial_transition',[id,section,4,'unpublished']);
    assert.equal(await visitor('editorial_detail',[section,draft.slug]),null);
    assert.equal((await visitor('editorial_sitemap')).some((row) => row.slug===draft.slug),false);
    await rpc('editorial_transition',[id,section,5,'archived']);
    await assert.rejects(rpc('editorial_save',[id,section,6,original]),{code:'22023'});
    const {rows:history} = await role('authenticated',owner,'select action,actor_id from public.editorial_audit where article_id=$1 order by id',[id]);
    assert.deepEqual(history.map(({action})=>action),['created','edited','published','edited','unpublished','archived']);
    assert.ok(history.every(({actor_id})=>actor_id===ids.owner));
  }
  assert.deepEqual((await rpc('editorial_owner',['blogs'])).authors,['Fixture author']);
});

test('editorial images and structured content cannot bypass validation or publication', async () => {
  const id = await rpc('editorial_create',['news','Fixture image']);
  const other = await rpc('editorial_create',['news','Other fixture']);
  const image = 'a1b2c3d4-abcd-4abc-8abc-a1b2c3d4e5f6';
  const path = id + '/' + image + '.webp';
  const upload = "insert into storage.objects (bucket_id,name) values ('editorial-media',$1)";
  const args = [id,'news',1,ids.owner,image,path,'image/webp',200];
  const unsafe = { type:'doc', content:[{type:'paragraph',content:[{type:'text',text:'Fixture',marks:[{type:'link',attrs:{href:'javascript:void(0)'}}]}]}] };
  await assert.rejects(rpc('editorial_save',[id,'news',1,article('Fixture',{body:unsafe})]),{code:'22023'});
  await assert.rejects(rpc('editorial_save',[id,'news',1,article('Fixture',{privateNotes:'Forbidden'})]),{code:'22023'});
  await assert.rejects(role('authenticated',owner,upload,[path]),{code:'42501'});
  await assert.rejects(rpc('editorial_register_image',args),{code:'42501'});
  await assert.rejects(rpc('editorial_register_image',args,{},'service_role'),{code:'22023'});
  await db.query(upload,[path]);
  await assert.rejects(rpc('editorial_register_image',[...args.slice(0,3),ids.outsider,...args.slice(4)],{},'service_role'),{code:'42501'});
  assert.equal(await rpc('editorial_register_image',args,{},'service_role'),image);
  assert.equal(await visitor('editorial_public_image',[image]),null);
  assert.equal(await rpc('editorial_owner_image',[image],firstFactor),null);
  assert.equal((await rpc('editorial_owner_image',[image])).object_path,path);
  assert.equal((await role('anon',{},'select * from storage.objects where name=$1',[path])).rows.length,0);

  const data = article('Fixture news with image',{cover:image,coverAlt:'Fixture cover',
    body:{type:'doc',content:[paragraph('Fixture'),{type:'image',attrs:{src:'/media/editorial/'+image,alt:'Fixture inline',title:'Fixture caption'}}]}});
  await assert.rejects(rpc('editorial_save',[other,'news',1,data]),{code:'22023'});
  await rpc('editorial_save',[id,'news',1,data]);
  await rpc('editorial_transition',[id,'news',2,'published']);
  assert.equal((await visitor('editorial_public_image',[image])).object_path,path);
  await rpc('editorial_save',[id,'news',3,{...data,cover:'',coverAlt:''}]);
  assert.equal((await visitor('editorial_public_image',[image])).object_path,path);
  await rpc('editorial_transition',[id,'news',4,'published']);
  assert.equal((await visitor('editorial_public_image',[image])).object_path,path);
  await rpc('editorial_save',[id,'news',5,article('Fixture without image')]);
  await rpc('editorial_transition',[id,'news',6,'published']);
  assert.equal(await visitor('editorial_public_image',[image]),null);
  await rpc('editorial_transition',[id,'news',7,'archived']);
});

test('related articles share their section and promote matching topics', async () => {
  const fixtures = [
    ['news','Fixture source',['Infrastructure']],
    ['news','Fixture match',['Infrastructure']],
    ['news','Fixture fallback',['Policy']],
    ['blogs','Fixture other section',['Infrastructure']],
  ];
  const slugs = [];
  for (const [section,title,tags] of fixtures) {
    const id = await rpc('editorial_create',[section,title]);
    slugs.push((await rpc('editorial_owner',[section,id])).item.slug);
    await rpc('editorial_save',[id,section,1,article(title,{tags})]);
    await rpc('editorial_transition',[id,section,2,'published']);
  }
  assert.deepEqual((await visitor('editorial_detail',['news',slugs[0]])).related.map(({slug})=>slug),slugs.slice(1,3));
});
