import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { ids } from './backend/ids.mjs';
import { totp } from './backend/totp.mjs';

test.describe.configure({ timeout: 60_000 });

async function enterCredentials(page: Page, email: string, password = 'FixturePassword!2026') {
  await page.getByLabel('Owner email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('the public adapter queries PostgreSQL and publishes only approved media', async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'View Fixture published home' })).toBeVisible();
  await page.goto('/properties/category/residential?q=fixture+home&bhk=2&maxArea=800');
  await expect(page.getByText('1 property matching fixture home')).toBeVisible();
  await page.getByRole('link', { name: 'View Fixture published home' }).click();
  await expect(page).toHaveURL('/properties/fixture-published', { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Fixture published home', level: 1 })).toBeVisible();
  await expect(page.getByText('Fixture registration')).toBeVisible();
  await expect(page.getByText('Fixture lift')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Private fixture');
  await expect(page.getByRole('link', { name: 'View on map' })).toHaveCount(0);
  const media = await request.get(`/media/${ids.cover}`);
  expect(media.status()).toBe(200);
  expect(media.headers()['content-type']).toBe('image/webp');
  expect(media.headers()['cache-control']).toContain('no-store');
  expect(media.headers()['x-content-type-options']).toBe('nosniff');
  expect((await request.get(`/media/${ids.draftMedia}`)).status()).toBe(404);
  expect((await request.get(`/media/${ids.unapprovedMedia}`)).status()).toBe(404);
  for (const slug of ['fixture-draft', 'fixture-unapproved', 'fixture-scheduled']) {
    expect((await request.get(`/properties/${slug}`)).status()).toBe(404);
  }
  expect((await request.get(`/_next/image?url=%2Fmedia%2F${ids.cover}&w=640&q=75`)).status()).toBe(400);
});

test('public media accepts only catalogue UUIDs and ignores path and bucket overrides', async ({ request }) => {
  const randomId = randomUUID();
  const approvedPath = `${ids.published}/photo/${ids.cover}.webp`;
  const privatePath = `${ids.published}/brochure/${ids.unapprovedMedia}.pdf`;
  for (const id of [randomId, ids.draftMedia, ids.unapprovedMedia, ids.unmatchedObject, ids.mismatchedMedia,
    'invalid', `${ids.cover}%0A`, encodeURIComponent(approvedPath)]) {
    const response = await request.get(`/media/${id}?object_path=${encodeURIComponent(approvedPath)}&bucket=property-media`);
    expect(response.status(), id).toBe(404);
    expect(response.headers()['cache-control'], id).toContain('no-store');
    expect(response.headers()['x-content-type-options'], id).toBe('nosniff');
    expect(await response.body(), id).toHaveLength(0);
  }
  const override = await request.get(`/media/${ids.cover}?bucket=another-bucket&object_path=${encodeURIComponent(privatePath)}&id=${ids.unapprovedMedia}`);
  expect(override.status()).toBe(200);
  expect(override.headers()['content-type']).toBe('image/webp');
  expect(override.headers()['content-disposition']).toBe('inline');
  expect(await override.body()).toEqual(await readFile('public/images/pranjali-logo.webp'));
});

test('wrong credentials and a signed-in non-owner cannot enter the owner area', async ({ page, request, baseURL }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/login');
  await enterCredentials(page, 'owner@example.test', 'wrong-password');
  await expect(page.locator('.owner-form').getByRole('alert')).toContainText('Unable to sign in');
  await page.reload();
  await enterCredentials(page, 'outsider@example.test');
  await expect(page.locator('.owner-form').getByRole('alert')).toContainText('Unable to sign in');
  await page.goto('/admin/mfa');
  await expect(page).toHaveURL('/admin/login');
  expect((await request.post('/admin/media/upload', { headers: { origin: baseURL! } })).status()).toBe(401);
});

test('MFA gates owner access and validated uploads stay private pending approval', async ({ page, context, baseURL }) => {
  await page.goto('/admin/login');
  await enterCredentials(page, 'owner@example.test');
  await expect(page).toHaveURL('/admin/mfa');
  const url = '/admin/media/upload';
  const headers = { origin: baseURL! };
  expect((await context.request.post(url, { headers })).status()).toBe(403);
  await page.getByRole('button', { name: 'Set up authenticator' }).click();
  const key = (await page.locator('.owner-setup-key').innerText()).trim();
  await page.getByLabel('Six-digit code').fill(String((Number(totp(key)) + 1) % 1_000_000).padStart(6, '0'));
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page.locator('.owner-form').getByRole('alert')).toContainText('could not be verified');
  await page.getByLabel('Six-digit code').fill(totp(key));
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('heading', { name: 'Property listings', exact: true })).toBeVisible();
  expect((await context.cookies()).find(({ name }) => name.includes('-auth-token'))?.httpOnly).toBe(true);
  expect((await context.request.post(url, { headers: { origin: 'https://example.test' } })).status()).toBe(403);

  const pdf = await readFile('tests/fixtures/fixture-document.pdf');
  const multipart = { propertyId: ids.published, revision: '1', kind: 'brochure', label: 'Fixture upload', file: { name: 'fixture.pdf', mimeType: 'application/pdf', buffer: pdf } };
  const invalid = await context.request.post(url, { headers, multipart: { ...multipart, file: { ...multipart.file, buffer: Buffer.from('not a document') } } });
  expect(invalid.status()).toBe(415);
  const uploaded = await context.request.post(url, { headers, multipart });
  expect(uploaded.status(), await uploaded.text()).toBe(201);
  const { id, approved } = await uploaded.json();
  expect(approved).toBe(false);
  expect((await context.request.get(`/media/${id}`)).status()).toBe(404);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/admin/login');
  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/login');
  await enterCredentials(page, 'owner@example.test');
  await expect(page).toHaveURL('/admin/mfa');
  await expect(page.getByRole('button', { name: 'Set up authenticator' })).toHaveCount(0);
});


test('owners can review and publish a working copy while the previous version remains live', async ({ page, context, baseURL, browser }) => {
  test.setTimeout(120_000);
  await page.goto('/admin/login');
  await enterCredentials(page, 'owner@example.test');
  await expect(page).toHaveURL('/admin/mfa');
  expect((await context.request.get('/admin/properties/' + ids.published + '/preview', { maxRedirects: 0 })).headers().location).toBe('/admin/mfa');
  const code = page.getByLabel('Six-digit code');
  if (await page.getByRole('button', { name: 'Set up authenticator' }).isVisible()) {
    await page.getByRole('button', { name: 'Set up authenticator' }).click();
    const key = (await page.locator('.owner-setup-key').innerText()).trim();
    await code.fill(totp(key));
  } else {
    await code.fill(totp('JBSWY3DPEHPK3PXP'));
  }
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page).toHaveURL('/admin');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Archived' }).click();
  await expect(page.getByRole('heading', { name: 'No listings on this page' })).toBeVisible();
  await page.getByRole('link', { name: 'Add property' }).click();
  await page.getByLabel('Property title').fill('Fixture owner workflow');
  await page.getByLabel('Property type').selectOption('residential');
  await page.getByLabel('Listing for').selectOption('sale');
  await page.getByLabel('Locality').fill('Fixture locality');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('status')).toContainText('Draft created');
  const edit = new URL(page.url()).pathname;
  const id = edit.split('/')[3];
  await page.getByText('Private owner information', { exact: true }).click();
  await page.getByLabel('Private street address').fill('Fixture private street');
  await page.getByRole('button', { name: 'Add configuration' }).click();
  await page.getByRole('button', { name: 'Add configuration' }).click();
  await page.getByLabel('Configuration name').nth(1).fill('Fixture two BHK');
  await page.getByRole('button', { name: 'Remove configuration 1' }).click();
  await expect(page.getByLabel('Configuration name')).toHaveValue('Fixture two BHK');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('status')).toContainText('Draft saved');
  const fixture = await readFile('tests/fixtures/fixture-document.pdf');
  for (const [index, label] of ['Fixture public brochure', 'Fixture private brochure'].entries()) {
    const uploaded = await context.request.post('/admin/media/upload', {
      headers: { origin: baseURL! },
      multipart: { propertyId: id, revision: String(2 + index), kind: 'brochure', label,
        file: { name: 'fixture.pdf', mimeType: 'application/pdf', buffer: fixture } },
    });
    expect(uploaded.status(), await uploaded.text()).toBe(201);
  }
  await page.goto(edit);
  await page.getByRole('button', { name: 'Move up Fixture private brochure' }).click();
  await expect(page.locator('.admin-media li').first()).toContainText('Fixture private brochure');
  await page.getByLabel('Show publicly after publishing · Fixture public brochure').check();
  await page.getByText('Public address and map', { exact: true }).click();
  await page.getByLabel('Exact address to show publicly').fill('Fixture approved public address');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('status')).toContainText('Draft saved');
  await page.getByRole('link', { name: 'Review draft' }).click();
  await expect(page.getByRole('heading', { name: 'Private preview' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Fixture private street');
  await expect(page.getByRole('link', { name: 'Fixture public brochure' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Fixture private brochure' })).toHaveCount(0);
  const previewPath = new URL(page.url()).pathname;
  const preview = await context.request.get(previewPath);
  expect(preview.headers()['cache-control']).toContain('no-store');
  expect(preview.headers()['x-robots-tag']).toContain('noindex');
  const visitor = await browser.newContext({ baseURL });
  try {
    const anon = await visitor.request.get(previewPath, { maxRedirects: 0 });
    expect(anon.headers().location).toBe('/admin/login');
    const documentHref = await page.getByRole('link', { name: 'Fixture public brochure' }).getAttribute('href');
    expect((await visitor.request.get(documentHref!)).status()).toBe(404);
    expect((await context.request.get(documentHref!)).status()).toBe(200);
    await page.getByLabel('I reviewed this draft and am ready to publish it.').check();
    await page.getByLabel('I approve showing the address or map label in this preview.').check();
    await page.getByRole('button', { name: 'Publish listing' }).click();
    await expect(page.getByRole('status')).toContainText('now live');
    const live = (await page.getByRole('link', { name: 'View live listing' }).getAttribute('href'))!;
    const livePage = await visitor.newPage();
    await livePage.goto(live);
    await expect(livePage.getByRole('heading', { name: 'Fixture owner workflow' })).toBeVisible();
    await expect(livePage.locator('main')).not.toContainText('Fixture private');
    const publicPdfHref = (await livePage.getByRole('link', { name: 'Fixture public brochure' }).getAttribute('href'))!;
    const pdf = await visitor.request.get(publicPdfHref);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toBe('application/pdf');
    expect(pdf.headers()['content-disposition']).toMatch(/^attachment; filename="property-brochure-[0-9a-f]{8}\.pdf"$/);
    expect(pdf.headers()['content-security-policy']).toContain('sandbox');
    expect(pdf.headers()['cache-control']).toBe('private, no-store');
    expect(pdf.headers()['x-content-type-options']).toBe('nosniff');
    expect(await pdf.body()).toEqual(fixture);
    await page.getByLabel('Property title').fill('Fixture owner workflow edited');
    await page.getByRole('button', { name: 'Remove Fixture public brochure' }).click();
    await page.getByLabel('Show publicly after publishing · Fixture private brochure').check();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('status')).toContainText('Draft saved');
    await livePage.reload();
    await expect(livePage.getByRole('heading', { name: 'Fixture owner workflow', exact: true })).toBeVisible();
    await expect(livePage.getByRole('link', { name: 'Fixture public brochure' })).toBeVisible();
    await page.getByRole('link', { name: 'Review draft' }).click();
    await page.getByLabel('I reviewed this draft and am ready to publish it.').check();
    await page.getByLabel('I approve showing the address or map label in this preview.').check();
    await page.getByRole('button', { name: 'Publish changes' }).click();
    await expect(page.getByRole('status')).toContainText('now live');
    await livePage.reload();
    await expect(livePage.getByRole('heading', { name: 'Fixture owner workflow edited', exact: true })).toBeVisible();
    await expect(livePage.getByRole('link', { name: 'Fixture public brochure' })).toHaveCount(0);
    expect((await visitor.request.get(publicPdfHref)).status()).toBe(404);
    const remainingPdfHref = (await livePage.getByRole('link', { name: 'Fixture private brochure' }).getAttribute('href'))!;
    expect((await visitor.request.get(remainingPdfHref)).status()).toBe(200);
    await page.getByLabel('I want to hide this listing from customers.').check();
    await page.getByRole('button', { name: 'Unpublish listing' }).click();
    await expect(page.getByRole('status')).toContainText('Unpublished');
    expect((await visitor.request.get(live)).status()).toBe(404);
    const withdrawn = await visitor.request.get(remainingPdfHref);
    expect(withdrawn.status()).toBe(404);
    expect(withdrawn.headers()['cache-control']).toBe('private, no-store');
    await page.getByLabel('I want to archive this listing and close it to editing.').check();
    await page.getByRole('button', { name: 'Archive listing' }).click();
    await expect(page.getByRole('status')).toContainText('Archived');
    await page.getByText('Recent activity', { exact: true }).click();
    await expect(page.locator('.admin-activity li').first()).toContainText('Archived');
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  } finally { await visitor.close(); }
});
