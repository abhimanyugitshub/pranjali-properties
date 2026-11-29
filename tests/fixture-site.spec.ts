import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe.configure({ timeout: 60_000 });

test('sorts scoped listings and preserves filter criteria across pages', async ({ page }) => {
  await page.goto('/properties/category/residential?q=Fixture+locality+A&transaction=sale');
  await expect(page.getByText('TEST FIXTURES ONLY · SYNTHETIC INVENTORY')).toBeVisible();
  await expect(page.getByText('12 properties matching Fixture locality A')).toBeVisible();
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('price-asc');
  await page.getByRole('button', { name: 'Apply sort' }).click();
  const titles = page.locator('.listing-grid h3');
  await expect(titles).toHaveCount(9);
  await expect(titles.first()).toHaveText('Fixture residential 01');
  await expect(page.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/properties/category/residential?q=Fixture+locality+A&transaction=sale&sort=price-asc&page=2');
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(titles).toHaveCount(3);
  await expect(titles.last()).toHaveText('Fixture detailed property');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveValue('Fixture locality A');
  await page.getByRole('link', { name: 'Previous page' }).click();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await page.goto('/properties/category/residential?q=Fixture+locality+A&transaction=sale&sort=price-asc&page=99');
  await expect(page).toHaveURL(/page=2$/);
});

test('applies configuration, possession, BHK, budget and area to real fixture records', async ({ page }) => {
  await page.goto('/properties/category/residential');
  await page.getByRole('searchbox').fill('fixture locality a');
  await page.getByText('More filters', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Configuration' }).selectOption('apartment');
  await page.getByRole('combobox', { name: 'Possession' }).selectOption('ready');
  await page.getByRole('combobox', { name: 'BHK', exact: true }).selectOption('2');
  await page.getByRole('spinbutton', { name: 'Min. budget (₹)' }).fill('190000');
  await page.getByRole('spinbutton', { name: 'Max. budget (₹)' }).fill('240000');
  await page.getByRole('spinbutton', { name: 'Min. carpet area (sq ft)' }).fill('700');
  await page.getByRole('spinbutton', { name: 'Max. carpet area (sq ft)' }).fill('800');
  await page.getByRole('button', { name: 'Search properties' }).click();
  await expect(page.getByRole('heading', { name: 'Fixture detailed property' })).toBeVisible();
  await expect(page.locator('.listing-grid h3')).toHaveCount(1);
  await page.getByRole('spinbutton', { name: 'Min. carpet area (sq ft)' }).fill('900');
  await page.getByRole('spinbutton', { name: 'Max. carpet area (sq ft)' }).fill('1200');
  await page.getByRole('button', { name: 'Search properties' }).click();
  await expect(page.getByRole('heading', { name: 'No properties match your search' })).toBeVisible();
  await expect(page.locator('.listing-grid h3')).toHaveCount(0);
});

test('opens a detail from its card and uses the gallery, documents and related listings', async ({ page, request }) => {
  await page.goto('/properties/category/sale?q=Fixture+detailed');
  await page.getByRole('link', { name: 'View Fixture detailed property' }).click();
  await expect(page).toHaveURL('/properties/fixture-detailed-property');
  await expect(page.getByRole('heading', { name: 'Fixture detailed property', level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Fixture cover illustration' })).toBeVisible();
  const thumbnail = page.getByRole('button', { name: 'Show photo 2, Fixture interior illustration' });
  await thumbnail.focus();
  await page.keyboard.press('Enter');
  await expect(thumbnail).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: 'Fixture interior illustration' })).toBeVisible();
  await expect(page.getByText('Photo 2 of 3')).toBeVisible();
  for (const name of ['Configurations', 'Amenities', 'Floor plans', 'Brochures', 'Project details', 'Location', 'Related properties']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(page.getByText('May 2025')).toBeVisible();
  await expect(page.getByText('₹2,00,000 – ₹2,40,000')).toBeVisible();
  await expect(page.getByText('Fixture address')).toBeVisible();
  await expect(page.getByRole('link', { name: /Fixture floor plan/ })).toHaveAttribute('href', '/fixture-document.pdf');
  await expect(page.getByRole('link', { name: /Fixture brochure/ })).toHaveAttribute('href', '/fixture-document.pdf');
  const document = await request.get('/fixture-document.pdf');
  expect(document.ok()).toBeTruthy();
  expect(document.headers()['content-type']).toContain('application/pdf');
  await expect(page.getByRole('link', { name: 'View on map' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Fixture%20address%2C%20Fixture%20locality%20A%2C%20Fixture%20city');
  await expect(page.getByRole('link', { name: 'Email an enquiry' })).toHaveAttribute('href', /Fixture%20detailed%20property$/);
  const related = page.getByRole('region', { name: 'Related properties' });
  await expect(related.locator('article')).toHaveCount(3);
  await expect(related.getByRole('link', { name: 'View Fixture detailed property' })).toHaveCount(0);
  expect(await page.locator('html').evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(await page.locator('html').evaluate((html) => html.clientWidth));
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(audit.violations).toEqual([]);
});

test('renders commercial lease records and omits missing detail sections', async ({ page }) => {
  await page.goto('/properties/category/lease?type=commercial');
  await expect(page.getByText('1 property', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'View Fixture commercial lease' }).click();
  await expect(page.getByRole('heading', { name: 'Fixture commercial lease', level: 1 })).toBeVisible();
  await expect(page.getByText('₹50,000 / month')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Location', exact: true })).toBeVisible();
  for (const name of ['Configurations', 'Amenities', 'Floor plans', 'Brochures', 'Project details', 'Related properties']) {
    await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
  }
});
