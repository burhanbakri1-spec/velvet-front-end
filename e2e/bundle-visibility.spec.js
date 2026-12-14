import path from 'node:path';
import { test, expect } from '@playwright/test';

/**
 * Bundle visibility is independent from purchase readiness.
 * Runs against a storefront build pointed at a real API (VELVET_API_URL) that serves the Velvet bundles.
 *   - every published + active bundle is listed exactly once (Needs Review => "Coming soon")
 *   - Needs Review bundles show name, price, existing components and a disabled action, never review warnings
 *   - Ready bundles remain purchasable
 *   - direct API purchase attempts for incomplete bundles are rejected
 */
const API = process.env.VELVET_API_URL || 'http://127.0.0.1:5601';
const HEADERS = { 'X-Company-Id': 'kids-velvet', 'X-Site-Id': 'kids-velvet-storefront' };
const VELVET_SLUGS = [
  'little-artist', 'smart-drawing', 'little-chef', 'early-learning', 'junior-explorer', 'little-engineer',
  'world-of-architecture', 'little-beauty', 'little-photographer', 'family-fun', 'muslim-kids',
];
const READY_SLUG = process.env.VELVET_READY_SLUG || 'zz-release-journey'; // a bundle that is Ready in the target environment
const FORBIDDEN = /needs[ _-]?review|unresolved|commercial|discrepancy|readiness|PRODUCT_REVIEW|UNRESOLVED|مراجعة/i;
const shots = (testInfo, name) => path.resolve(testInfo.project.outputDir, 'bundle-visibility', name);

async function loadApiBundles(request) {
  const response = await request.get(`${API}/api/bundles?includeUnavailable=1`, { headers: HEADERS });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

for (const locale of ['en', 'ar']) {
  for (const [label, width, height] of [['desktop', 1366, 900], ['mobile', 390, 844]]) {
    test(`all Velvet bundles are visible once; incomplete ones are Coming soon (${locale}, ${label})`, async ({ page, request }, testInfo) => {
      await page.setViewportSize({ width, height });
      const apiBundles = await loadApiBundles(request);
      const apiBySlug = new Map(apiBundles.map((bundle) => [bundle.slug, bundle]));
      for (const slug of VELVET_SLUGS) expect(apiBySlug.has(slug), `API lists ${slug}`).toBeTruthy();

      await page.goto(`/${locale}/bundles`, { waitUntil: 'domcontentloaded' });
      const cards = page.getByTestId('bundle-card');
      await expect(cards).toHaveCount(apiBundles.length);
      expect(await page.evaluate(() => document.documentElement.dir)).toBe(locale === 'ar' ? 'rtl' : 'ltr');

      for (const slug of VELVET_SLUGS) {
        const card = page.locator(`[data-testid="bundle-card"][data-bundle-slug="${slug}"]`);
        await expect(card, `${slug} appears exactly once`).toHaveCount(1);
        const api = apiBySlug.get(slug);
        await expect(card.locator('h3')).not.toHaveText('');
        await expect(card).toContainText(String(Math.round(api.finalPrice)));
        if (api.saleState === 'coming_soon') {
          await expect(card).toHaveAttribute('data-sale-state', 'coming_soon');
          await expect(card.getByTestId('bundle-coming-soon')).toHaveText(locale === 'ar' ? 'قريباً' : 'Coming soon');
        }
        // No purchase / quick-buy action on any bundle card.
        await expect(card.getByRole('button')).toHaveCount(0);
      }
      const pageText = await page.locator('main, #root').first().innerText();
      expect(pageText).not.toMatch(FORBIDDEN);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
      await page.screenshot({ path: shots(testInfo, `bundles-${locale}-${label}.png`), fullPage: true });
    });
  }
}

for (const locale of ['en', 'ar']) {
  test(`Needs Review detail pages are disabled, safe and complete (${locale})`, async ({ page, request }, testInfo) => {
    const apiBundles = await loadApiBundles(request);
    const incomplete = apiBundles.filter((bundle) => bundle.saleState === 'coming_soon' && VELVET_SLUGS.includes(bundle.slug));
    expect(incomplete.length).toBeGreaterThan(0);
    for (const bundle of incomplete) {
      await page.goto(`/${locale}/bundles/${bundle.slug}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('bundle-title')).not.toHaveText('');
      const add = page.getByTestId('bundle-add');
      await expect(add).toBeDisabled();
      await expect(add).toHaveText(locale === 'ar' ? 'قريباً' : 'Coming soon');
      await expect(page.getByTestId('bundle-price')).toContainText(String(Math.round(bundle.finalPrice)));
      if (bundle.items.length === 0) await expect(page.getByTestId('bundle-contents-soon')).toBeVisible();
      else await expect(page.locator('.bundle-components li')).toHaveCount(bundle.items.length);
      expect(await page.locator('#root').innerText()).not.toMatch(FORBIDDEN);
      if (bundle.slug === 'little-beauty') await page.screenshot({ path: shots(testInfo, `little-beauty-${locale}.png`), fullPage: true });
    }
  });
}

test('a Ready bundle stays purchasable', async ({ page, request }) => {
  const apiBundles = await loadApiBundles(request);
  const ready = apiBundles.find((bundle) => bundle.slug === READY_SLUG);
  test.skip(!ready || ready.saleState !== 'available', 'no Ready bundle in this environment');
  await page.goto(`/en/bundles/${READY_SLUG}`, { waitUntil: 'domcontentloaded' });
  const add = page.getByTestId('bundle-add');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(add).toHaveText('Added to cart');
});

test('brand page and search list every bundle once', async ({ page, request }) => {
  const apiBundles = await loadApiBundles(request);
  await page.goto('/en/brands/velvet-bundles', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('brand-bundles').getByTestId('bundle-card')).toHaveCount(apiBundles.length);
  for (const slug of VELVET_SLUGS) {
    await expect(page.locator(`[data-testid="brand-bundles"] [data-bundle-slug="${slug}"]`)).toHaveCount(1);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/en/', { waitUntil: 'domcontentloaded' });
  await page.locator('#header-search').fill('beauty');
  const results = page.getByRole('listbox').getByTestId('search-bundle-results');
  await expect(results).toContainText(/beauty/i);
  await expect(results).toContainText('Coming soon');
});

test('direct API purchase attempts for incomplete bundles are rejected and reveal nothing internal', async ({ request }) => {
  const apiBundles = await loadApiBundles(request);
  const incomplete = apiBundles.filter((bundle) => bundle.saleState === 'coming_soon');
  expect(incomplete.length).toBeGreaterThan(0);
  for (const bundle of incomplete) {
    expect(bundle.purchasable).toBe(false);
    expect(bundle.readiness).toBeUndefined();
    expect(bundle.unresolvedComponents).toBeUndefined();
    const quote = await request.post(`${API}/api/bundles/${bundle.slug}/price`, { headers: HEADERS, data: {} });
    expect(quote.status()).toBe(409);
    expect(JSON.stringify(await quote.json())).not.toMatch(FORBIDDEN);
    const order = await request.post(`${API}/api/orders`, {
      headers: { ...HEADERS, 'Idempotency-Key': `e2e-${bundle.slug}-${Date.now()}` },
      data: { customer: { name: 'E2E', phone: '599000000', city: 'R', address: 'A' }, items: [{ bundleId: bundle.id, quantity: 1 }] },
    });
    expect([400, 401, 403, 409]).toContain(order.status());
  }
});
