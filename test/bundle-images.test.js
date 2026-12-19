import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toBundleView } from '../src/data/bundles.js';
import { getProductBySlug } from '../src/data/velvetCatalog.js';
import { translations } from '../src/i18n/translations.js';

const firstProduct = getProductBySlug('pocket-worlds-starter-set');
const secondProduct = getProductBySlug('odd-pals-plush');

function bundlePayload(overrides = {}) {
  return {
    id: 'bundle-1',
    slug: 'test-bundle',
    name: 'Test Bundle',
    nameAr: 'بكج تجريبي',
    items: [
      { id: 'item-1', productId: 'play-1', slug: firstProduct.slug, quantity: 1, unitPrice: 34, lineTotal: 34, available: true },
      { id: 'item-2', productId: 'play-2', slug: secondProduct.slug, quantity: 1, unitPrice: 28, lineTotal: 28, available: true },
    ],
    imageUrl: '',
    galleryImages: [],
    ...overrides,
  };
}

test('cover uses imageUrl while galleryImages keeps only the ordered custom URLs', () => {
  const view = toBundleView(bundlePayload({
    imageUrl: 'https://cdn.test/bundles/cover.jpg',
    galleryImages: ['https://cdn.test/bundles/one.jpg', 'https://cdn.test/bundles/two.jpg'],
  }));

  assert.equal(view.image, 'https://cdn.test/bundles/cover.jpg');
  assert.deepEqual(view.galleryImages, ['https://cdn.test/bundles/one.jpg', 'https://cdn.test/bundles/two.jpg']);
  assert.ok(!view.galleryImages.includes(view.items[0].image));
});

test('cover falls back to the first custom gallery image when no cover URL exists', () => {
  const view = toBundleView(bundlePayload({
    galleryImages: ['https://cdn.test/bundles/first.jpg', 'https://cdn.test/bundles/second.jpg'],
  }));

  assert.equal(view.image, 'https://cdn.test/bundles/first.jpg');
  assert.deepEqual(view.galleryImages, ['https://cdn.test/bundles/first.jpg', 'https://cdn.test/bundles/second.jpg']);
});

test('cover falls back to the first component image when neither cover nor gallery exists', () => {
  const view = toBundleView(bundlePayload());

  assert.equal(view.image, firstProduct.image);
  assert.deepEqual(view.galleryImages, []);
});

test('component images stay tied to catalog products even when a custom gallery exists', () => {
  const view = toBundleView(bundlePayload({
    imageUrl: 'https://cdn.test/bundles/cover.jpg',
    galleryImages: ['https://cdn.test/bundles/one.jpg', 'https://cdn.test/bundles/two.jpg'],
  }));

  assert.equal(view.items[0].image, firstProduct.image);
  assert.equal(view.items[1].image, secondProduct.image);
  assert.deepEqual(view.componentImages, [firstProduct.image, secondProduct.image]);
});

test('empty or malformed custom galleries remain empty instead of borrowing component images', () => {
  const empty = toBundleView(bundlePayload({ galleryImages: [] }));
  const missing = toBundleView(bundlePayload({ galleryImages: undefined }));
  const malformed = toBundleView(bundlePayload({ galleryImages: ['', 42, null, 'https://cdn.test/bundles/one.jpg'] }));

  assert.deepEqual(empty.galleryImages, []);
  assert.deepEqual(missing.galleryImages, []);
  assert.deepEqual(malformed.galleryImages, ['https://cdn.test/bundles/one.jpg']);
  assert.ok(!malformed.galleryImages.includes(firstProduct.image));
  assert.equal(empty.image, firstProduct.image);
  assert.equal(missing.image, firstProduct.image);
});

test('details render the cover and ordered gallery while component rows keep component images', () => {
  const source = fs.readFileSync(new URL('../src/pages/BundleDetailsPage.jsx', import.meta.url), 'utf8');

  assert.match(source, /<BundleImage bundle=\{bundle\} className="bundle-detail__image" \/>/);
  assert.match(source, /galleryImages\.length > 1/);
  assert.match(source, /galleryImages\.map\(\(url, index\) =>/);
  assert.match(source, /src=\{url\}/);
  assert.match(source, /component\.image/);
  assert.match(source, /copy\.bundles\.galleryTitle/);
});

test('bundle cards stay cover-only and gallery styling is responsive and RTL-safe', () => {
  const card = fs.readFileSync(new URL('../src/components/BundleCard.jsx', import.meta.url), 'utf8');
  const styles = fs.readFileSync(new URL('../src/styles/bundles.css', import.meta.url), 'utf8');

  assert.doesNotMatch(card, /galleryImages/);
  assert.match(card, /<BundleImage bundle=\{bundle\} \/>/);
  assert.match(styles, /repeat\(auto-fit, minmax\(min\(100%, 112px\), 1fr\)\)/);
  assert.match(styles, /@media \(max-width: 760px\)/);
  assert.match(styles, /\.bundle-detail__layout \{ grid-template-columns: 1fr; \}/);
  assert.match(styles, /\/\* Velvet Product Bundles — storefront surfaces\. Logical properties keep AR\/EN mirrored\. \*\//);
  assert.equal(translations.en.bundles.galleryTitle, 'Bundle gallery');
  assert.equal(translations.ar.bundles.galleryTitle, 'معرض البكج');
});
