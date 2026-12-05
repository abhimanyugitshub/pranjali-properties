import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { runTestSite, stageTestSite } from '../test-site.mjs';
import { asRole, seedTestDatabase, testDatabase } from './database-harness.mjs';
import { ids } from './ids.mjs';
import { totp } from './totp.mjs';

// Loopback-only test double for the hosted HTTP services. Real RLS and RPCs run in PostgreSQL.
const appPort = process.argv[2];
const appOrigin = `http://127.0.0.1:${appPort}`;
const mockKey = 'sb_publishable_synthetic_test_only';
const writerKey = 'sb_secret_synthetic_test_only';
const db = await testDatabase();
await seedTestDatabase(db);
await db.exec("insert into public.property_working_copies(property_id,listing) select id,to_jsonb(p) from public.properties p");
// The original schema could contain a legacy path whose filename names a different media ID.
const unmatchedPath = `${ids.published}/photo/${ids.unmatchedObject}.webp`;
await db.query("insert into storage.objects(bucket_id,name) values ('property-media',$1)", [unmatchedPath]);
await db.query(`insert into public.property_media(id,property_id,kind,object_path,mime_type,bytes,label,approved)
  values ($1,$2,'photo',$3,'image/webp',20,'Fixture mismatched path',true)`, [ids.mismatchedMedia, ids.published, unmatchedPath]);
const project = await stageTestSite('backend');
const layoutPath = join(project, 'src', 'app', 'layout.tsx');
await writeFile(layoutPath, (await readFile(layoutPath, 'utf8')).replace('<SiteHeader />', '<p>TEST FIXTURES ONLY · SYNTHETIC BACKEND</p><SiteHeader />'));

const sessions = new Map();
const factors = new Map();
const challenges = new Map();
const secret = 'JBSWY3DPEHPK3PXP';
const fixturePhoto = {
  bytes: await readFile(new URL('../../public/images/pranjali-logo.webp', import.meta.url)), type: 'image/webp',
};
const objects = new Map([
  [`${ids.published}/photo/${ids.cover}.webp`, fixturePhoto],
  [`${ids.draft}/photo/${ids.draftMedia}.webp`, fixturePhoto],
  [unmatchedPath, fixturePhoto],
  [`${ids.published}/brochure/${ids.unapprovedMedia}.pdf`, {
    bytes: await readFile(new URL('../fixtures/fixture-document.pdf', import.meta.url)), type: 'application/pdf',
  }],
]);
const emails = new Map([['owner@example.test', ids.owner], ['outsider@example.test', ids.outsider]]);
const json = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(value));
};
const body = async (request) => Buffer.concat(await Array.fromAsync(request));
const parse = async (request) => JSON.parse((await body(request)).toString() || '{}');

function user(session) {
  return { id: session.sub, aud: 'authenticated', role: 'authenticated', email: session.email, app_metadata: {}, user_metadata: {}, created_at: '2025-01-01T00:00:00Z', factors: [...factors.values()].filter((factor) => factor.userId === session.sub) };
}

function issueSession(email, aal) {
  const now = Math.floor(Date.now() / 1000);
  const claim = { sub: emails.get(email), email, aud: 'authenticated', role: 'authenticated', aal, exp: now + 3600, iat: now, session_id: randomUUID() };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claim)}`;
  const token = `${input}.${createHmac('sha256', 'synthetic-auth-test-secret').update(input).digest('base64url')}`;
  sessions.set(token, claim);
  return { access_token: token, refresh_token: randomUUID(), expires_in: 3600, expires_at: claim.exp, token_type: 'bearer', user: user(claim) };
}

async function auth(request, res, path, token, session) {
  if (path === '/token' && request.method === 'POST') {
    const { email, password } = await parse(request);
    if (!emails.has(email) || password !== 'FixturePassword!2026') return json(res, 400, { code: 'invalid_credentials', msg: 'Invalid credentials' });
    return json(res, 200, issueSession(email, 'aal1'));
  }
  if (!session) return json(res, 401, { code: 'bad_jwt', msg: 'No valid session' });
  if (path === '/user') return json(res, 200, user(session));
  if (path === '/logout') { sessions.delete(token); res.writeHead(204); return res.end(); }
  if (path === '/factors' && request.method === 'POST') {
    const id = randomUUID();
    factors.set(id, { id, userId: session.sub, status: 'unverified', factor_type: 'totp', friendly_name: 'Fixture authenticator' });
    return json(res, 200, { id, type: 'totp', totp: { secret } });
  }
  const match = /^\/factors\/([\w-]+)(?:\/(challenge|verify))?$/.exec(path);
  const factor = match && factors.get(match[1]);
  if (!factor || factor.userId !== session.sub) return json(res, 400, { msg: 'Unknown factor' });
  if (request.method === 'DELETE') { factors.delete(factor.id); return json(res, 200, { id: factor.id }); }
  if (match[2] === 'challenge') {
    const id = randomUUID();
    challenges.set(id, factor.id);
    return json(res, 200, { id, type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 60 });
  }
  const { code, challenge_id: challenge } = await parse(request);
  if (challenges.get(challenge) !== factor.id || ![-30000, 0, 30000].some((offset) => code === totp(secret, Date.now() + offset))) {
    return json(res, 400, { msg: 'Invalid code' });
  }
  challenges.delete(challenge);
  factor.status = 'verified';
  return json(res, 200, issueSession(session.email, 'aal2'));
}

const rpcArguments = {
  catalogue_search: 'p_q p_type p_transaction p_kind p_possession p_bhk p_min_paise p_max_paise p_min_area p_max_area p_sort p_page p_scope_type p_scope_transaction p_featured'.split(' '),
  admin_working_copy: ['p_id'],
  admin_create_property: ['p_title','p_type','p_transaction','p_locality'],
  admin_save_property: ['p_id','p_revision','p_listing','p_configurations','p_media','p_private'],
  admin_property_transition: ['p_id','p_revision','p_action','p_confirm_location'],
  admin_register_media: 'p_id p_revision p_actor p_media_id p_kind p_path p_label p_mime p_bytes'.split(' '),
  catalogue_detail: ['p_slug'], catalogue_related: ['p_slug'], catalogue_media: ['p_id'], has_owner_membership: [], is_owner: [],
  editorial_create: ['p_section','p_title'],
  editorial_save: ['p_id','p_section','p_revision','p_data'],
  editorial_transition: ['p_id','p_section','p_revision','p_action'],
  editorial_register_image: 'p_id p_section p_revision p_actor p_image p_path p_mime p_bytes'.split(' '),
  editorial_list: ['p_section','p_q','p_tag','p_page'],
  editorial_detail: ['p_section','p_slug'],
  editorial_owner: ['p_section','p_id','p_page'],
  editorial_public_image: ['p_id'], editorial_owner_image: ['p_id'], editorial_sitemap: [],
};

async function rest(request, res, url, path, query) {
  if (path.startsWith('/rpc/')) {
    const name = path.slice(5);
    if (!Object.hasOwn(rpcArguments, name)) return json(res, 404, { message: 'Unknown fixture route' });
    const filters = await parse(request);
    const args = rpcArguments[name].filter((key) => Object.hasOwn(filters, key));
    const { rows } = await query(`select public.${name}(${args.map((key, index) => `${key} => $${index + 1}`).join(',')}) as result`, args.map((key) => typeof filters[key] === 'object' ? JSON.stringify(filters[key]) : filters[key]));
    return json(res, 200, rows[0].result);
  }
  if (path === '/properties' && request.method === 'GET') {
    const status = url.searchParams.get('publication_status')?.slice(3) ?? null;
    const { rows } = await query("select p.*, to_jsonb(w) as property_working_copies from public.properties p left join public.property_working_copies w on w.property_id=p.id where ($1::text is null or p.publication_status=$1) order by p.updated_at desc", [status]);
    return json(res,200,rows);
  }
  if (path === '/property_working_copies' && request.method === 'GET') {
    const { rows } = await query('select revision from public.property_working_copies where property_id=$1', [url.searchParams.get('property_id')?.slice(3)]);
    return json(res,200,rows);
  }
  if (path === '/property_media' && request.method === 'GET') {
    const property = url.searchParams.get('property_id')?.slice(3);
    if (property) {
      const { rows } = await query("select id,object_path from public.property_media where property_id=$1 and retired_at is not null and purged_at is null", [property]);
      return json(res,200,rows);
    }
    const { rows } = await query('select object_path,mime_type from public.property_media where id=$1 and retired_at is null', [url.searchParams.get('id')?.slice(3)]);
    return json(res,200,rows);
  }
  if (path === '/property_media' && request.method === 'PATCH') {
    const property = url.searchParams.get('property_id')?.slice(3);
    const ids = url.searchParams.get('id')?.slice(4,-1).split(',') ?? [];
    const { purged_at } = await parse(request);
    await query('update public.property_media set purged_at=$1 where property_id=$2 and id=any($3) and retired_at is not null',[purged_at,property,ids]);
    res.writeHead(204);
    return res.end();
  }
  return json(res, 404, { message: 'Unknown fixture endpoint' });
}

async function storage(request, res, path, query) {
  const match = /^\/object\/(?:authenticated\/)?(property-media|editorial-media)(?:\/|$)/.exec(path);
  if (!match) return json(res, 404, { message: 'Unknown fixture bucket' });
  const bucket = match[1];
  const location = decodeURIComponent(path.slice(match[0].length));
  if (request.method === 'POST') {
    await query('insert into storage.objects (bucket_id,name) values ($1,$2)', [bucket, location]);
    objects.set(location, { bytes: await body(request), type: request.headers['content-type'] });
    return json(res, 200, { Key: `${bucket}/${location}` });
  }
  if (request.method === 'DELETE') {
    const { prefixes } = await parse(request);
    const { rows } = await query('delete from storage.objects where bucket_id=$2 and name=any($1) returning name', [prefixes, bucket]);
    for (const { name } of rows) objects.delete(name);
    return json(res, 200, rows);
  }
  const { rows } = await query('select name from storage.objects where bucket_id=$2 and name=$1', [location, bucket]);
  const object = rows.length && objects.get(location);
  if (!object) return json(res, 404, { message: 'Asset not found' });
  res.writeHead(200, { 'Content-Type': object.type });
  return res.end(object.bytes);
}

const server = createServer(async (request, res) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    const token = request.headers.authorization?.replace(/^Bearer /, '');
    const session = sessions.get(token);
    const role = request.headers.apikey === writerKey ? 'service_role' : session ? 'authenticated' : 'anon';
    const query = (sql, args) => asRole(db, role, session ?? {}, (tx) => tx.query(sql, args));
    if (request.headers.apikey !== mockKey && request.headers.apikey !== writerKey) return json(res, 401, { message: 'Invalid synthetic key' });
    if (url.pathname.startsWith('/auth/v1/')) return await auth(request, res, url.pathname.slice(8), token, session);
    if (url.pathname.startsWith('/rest/v1/')) return await rest(request, res, url, url.pathname.slice(8), query);
    if (url.pathname.startsWith('/storage/v1/')) return await storage(request, res, url.pathname.slice(11), query);
    return json(res, 404, { message: 'Unknown fixture service' });
  } catch (error) {
    if (error.code !== '42501') console.error('Fixture HTTP service error:', error.message);
    return json(res, error.code === '42501' ? 403 : 500, { code: error.code ?? 'fixture_error', message: 'Fixture request failed' });
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const child = runTestSite(project, appPort, {
  SUPABASE_URL: `http://127.0.0.1:${server.address().port}`, SUPABASE_PUBLISHABLE_KEY: mockKey, SUPABASE_SECRET_KEY: writerKey, SUPABASE_REQUIRED: '1', APP_ORIGIN: appOrigin,
});
child.on('exit', async (code) => { server.close(); await db.close(); process.exitCode = code ?? 0; });
