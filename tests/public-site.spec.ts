import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('submits and clears catalogue criteria', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search location or name' }).fill('Hadapsar');
  await page.getByRole('combobox', { name: 'Property type' }).selectOption('residential');
  await page.getByRole('combobox', { name: 'Looking to' }).selectOption('rent');
  await page.getByRole('button', { name: 'Search properties' }).click();
  await expect(page).toHaveURL('/properties?q=Hadapsar&type=residential&transaction=rent');
  await expect(page.getByRole('heading', { name: 'No published listings yet' })).toBeVisible();
  await expect(page.getByText('0 properties matching Hadapsar')).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveValue('Hadapsar');
  await expect(page.getByRole('combobox', { name: 'Property type' })).toHaveValue('residential');
  await expect(page.getByRole('combobox', { name: 'Looking to' })).toHaveValue('rent');
  await page.getByRole('link', { name: 'Clear search' }).click();
  await expect(page).toHaveURL('/properties');
  await expect(page.getByRole('searchbox')).toHaveValue('');
});

test('opens storefront navigation and exposes contact channels', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  if (isMobile) {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(nav.getByRole('link', { name: 'Call us' })).toHaveAttribute('href', 'tel:+919960944477');
    await nav.getByRole('link', { name: 'Contact' }).focus();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
    await page.getByRole('button', { name: 'Open menu' }).click();
  }
  if (!isMobile) await expect(page.getByRole('link', { name: 'Call us' })).toBeVisible();
  await nav.getByRole('link', { name: 'Contact' }).click();
  await expect(page).toHaveURL('/#contact');
  await expect(page.getByRole('link', { name: '+91 99609 44477' })).toHaveAttribute('href', 'tel:+919960944477');
  await expect(page.getByRole('link', { name: 'pranjaliproperties84@gmail.com' })).toHaveAttribute('href', 'mailto:pranjaliproperties84@gmail.com');
  if (isMobile) await expect(page.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  expect(await page.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(
    await page.locator('html').evaluate((html) => html.clientWidth),
  );
});

test('category and locality links open the matching catalogue criteria', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Commercial properties/ }).click();
  await expect(page).toHaveURL('/properties/category/commercial');
  await expect(page.getByRole('heading', { level: 1, name: 'Commercial properties' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Property type' })).toHaveCount(0);
  await page.goto('/');
  await page.getByRole('link', { name: 'Baner', exact: true }).click();
  await expect(page).toHaveURL('/properties?q=Baner');
  await expect(page.getByRole('searchbox')).toHaveValue('Baner');
});

test('opens each public category and shows its empty state', async ({ page }) => {
  await page.goto('/properties');
  const categories = page.getByRole('navigation', { name: 'Property categories' });
  for (const [label, slug, heading] of [
    ['Residential', 'residential', 'Residential properties'],
    ['Commercial', 'commercial', 'Commercial properties'],
    ['For sale', 'sale', 'Properties for sale'],
    ['For rent', 'rent', 'Properties for rent'],
    ['For lease', 'lease', 'Properties for lease'],
  ]) {
    await categories.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(`/properties/category/${slug}`);
    await expect(categories.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No published listings yet' })).toBeVisible();
    await expect(page.locator('#main-content')).not.toContainText('Fixture');
  }
});

test('filters and sorts within a category and preserves criteria on refresh', async ({ page }) => {
  await page.goto('/properties/category/rent?transaction=sale');
  await expect(page.getByRole('combobox', { name: 'Looking to' })).toHaveCount(0);
  await page.getByRole('searchbox').fill('Hadapsar');
  await page.getByText('More filters', { exact: true }).click();
  await page.getByRole('combobox', { name: 'BHK', exact: true }).selectOption('2');
  await page.getByRole('spinbutton', { name: 'Max. budget (₹)' }).fill('75000');
  await page.getByRole('button', { name: 'Search properties' }).click();
  await expect(page).toHaveURL(/\/properties\/category\/rent\?.*bhk=2/);
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('price-desc');
  await page.getByRole('button', { name: 'Apply sort' }).click();
  await expect(page).toHaveURL('/properties/category/rent?q=Hadapsar&bhk=2&maxBudget=75000&sort=price-desc');
  await page.reload();
  await expect(page.getByRole('searchbox')).toHaveValue('Hadapsar');
  await expect(page.getByRole('combobox', { name: 'BHK', exact: true })).toHaveValue('2');
  await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue('price-desc');
  await page.getByRole('link', { name: 'Clear search' }).click();
  await expect(page).toHaveURL('/properties/category/rent');
  await expect(page.getByRole('heading', { level: 1, name: 'Properties for rent' })).toBeVisible();
  expect(await page.locator('html').evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(await page.locator('html').evaluate((html) => html.clientWidth));
});

test('focuses search from the hero and returns a useful missing page', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Explore properties' }).click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  const response = await page.goto('/properties/fixture-detailed-property');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  expect((await request.get('/properties/category/unknown')).status()).toBe(404);
  expect((await request.get('/fixture-document.pdf')).status()).toBe(404);
  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/login');
  await expect(page.getByRole('heading', { name: 'Owner sign-in' })).toBeVisible();
  await expect(page.getByRole('button', { name: /sign up|register/i })).toHaveCount(0);
});

test('ignores unrecognised and repeated catalogue parameters', async ({ page }) => {
  const response = await page.goto('/properties?q=Baner&q=Wakad&type=other&transaction=other');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Property type' })).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Looking to' })).toHaveValue('');
  await expect(page.getByRole('heading', { name: 'No published listings yet' })).toBeVisible();
});

test('checks homepage and expanded filters with axe', async ({ page, isMobile }) => {
  const verifyPage = async () => {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
  };
  await page.goto('/');
  if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click();
  await verifyPage();
  await page.goto('/properties/category/residential');
  await page.getByText('More filters', { exact: true }).click();
  await verifyPage();
});
