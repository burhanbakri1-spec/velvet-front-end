import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { createPlusStorefrontPayload, offlinePosterSvg } from '../test/fixtures/plusStorefrontPayload.js';

const apiHost = process.env.VITE_IGROUP_API_URL || 'https://api-staging.igroup.website';
const payload = createPlusStorefrontPayload();
const plusPosterUrl = 'https://api-staging.igroup.website/uploads/kids-velvet/whatsapp-image-2026-10-24-at-1-34-56-pm-2-1796284222737-cz8x9k.jpg';
const plusPosterPath = path.resolve('test-results/plus-live-poster.jpg');

for (const locale of ['ar', 'en']) {
  for (const width of [390, 1366]) {
    test(`VELVET PLUS is available across storefront surfaces (${locale}, ${width}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      let posterBody;
      let posterContentType;
      try {
        posterBody = await fs.promises.readFile(plusPosterPath);
        posterContentType = 'image/jpeg';
      } catch {
        posterBody = Buffer.from(offlinePosterSvg);
        posterContentType = 'image/svg+xml';
      }
      await page.route(`${apiHost}/api/storefront/content**`, (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload),
      }));
      await page.route(plusPosterUrl, (route) => route.fulfill({ body: posterBody, contentType: posterContentType }));
      await page.goto(`/${locale}/?view=showcases`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.home-brand')).toHaveCount(13);
      await expect(page.getByRole('heading', { name: 'VELVET PLUS' }).first()).toBeAttached();
      const plusBanner = page.locator('.home-brand').first();
      await expect(plusBanner.locator('.brand-showcase__notebook-edge')).toBeAttached();
      await expect(plusBanner.locator('.brand-showcase__notebook-logo')).toHaveAttribute('src', /^data:image\/svg\+xml/);
      await fs.promises.mkdir(path.resolve(testInfo.project.outputDir, 'dynamic-plus'), { recursive: true });
      await expect.poll(() => plusBanner.locator('.brand-showcase__image').evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
      await page.screenshot({ path: path.resolve(testInfo.project.outputDir, 'dynamic-plus', `home-${locale}-${width}.png`) });

      await page.goto(`/${locale}/brands/plus`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.brand-hero')).toBeVisible();
      await expect(page.locator('.brand-hero .category-hero__media')).toHaveAttribute('src', 'https://api-staging.igroup.website/uploads/kids-velvet/whatsapp-image-2026-10-24-at-1-34-56-pm-2-1796284222737-cz8x9k.jpg');
      await expect.poll(() => page.locator('.brand-hero .category-hero__media').evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
      await expect(page.locator('.category-showcases .home-brand')).toHaveCount(0);
      await page.screenshot({ path: path.resolve(testInfo.project.outputDir, 'dynamic-plus', `brand-page-${locale}-${width}.png`) });

      if (width < 700) {
        await page.locator('.menu-toggle').click();
        await page.getByRole('button', { name: locale === 'en' ? 'Brands' : 'البراندات' }).click();
        await expect(page.locator('.mobile-drawer__list a[href$="/brands/plus"]')).toBeAttached();
      } else {
        await page.getByRole('button', { name: locale === 'en' ? 'Categories' : 'الأقسام' }).click();
        await expect(page.locator('[data-mega-brand-list] [data-brand-slug="plus"]')).toBeAttached();
      }

      await page.goto(`/${locale}/products?brand=plus`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.brand-selector__chip[aria-label="VELVET PLUS"]')).toHaveAttribute('aria-current', 'page');
      await page.locator('.shop-filter-bar__toggle').click();
      await expect(page.locator('[data-filter-group="brand"] .filter-option__label').filter({ hasText: 'VELVET PLUS' })).toBeAttached();
      await expect(page.locator('.product-card')).toHaveCount(0);
    });
  }
}
