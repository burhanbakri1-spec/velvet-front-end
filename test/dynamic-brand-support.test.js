import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDynamicCatalog } from '../src/data/dynamicCatalog.js';
import {
  applyDynamicCatalog,
  filterProducts,
  getBrand,
  getBrandLogo,
  getBrandMedia,
  isGeneratedBrandLogo,
  velvetBrands,
} from '../src/data/velvetCatalog.js';
import {
  applyBrandMenuImages,
  applyPlatformNavigationCategories,
  getBrandMenuMedia,
} from '../src/data/platformContent.js';

const curatedSlugs = ['baby', 'kids', 'play', 'build', 'learn', 'create', 'games', 'move', 'collect', 'plush', 'books', 'muslim'];

function fixtureBrand(slug, id, sortOrder, extra = {}) {
  const title = slug === 'plus' ? 'VELVET PLUS' : `VELVET ${slug.toUpperCase()}`;
  return {
    id,
    slug,
    name: { en: title, ar: title },
    sortOrder,
    active: true,
    ...extra,
  };
}

function fixturePayload(brands) {
  const categories = [
    { id: 'plus-main', brandId: 'plus-id', slug: 'plus-toys', name: { en: 'PLUS Toys', ar: 'ألعاب بلس' }, sortOrder: 1 },
    { id: 'plus-sub', parentId: 'plus-main', brandId: 'plus-id', slug: 'plus-games', name: { en: 'PLUS Games', ar: 'ألعاب بلس' }, sortOrder: 1 },
  ];
  return {
    brands,
    categories,
    products: [{
      id: 'plus-product', slug: 'plus-toy', brandId: 'plus-id', mainCategoryId: 'plus-main', subcategoryId: 'plus-sub',
      name: { en: 'PLUS Toy', ar: 'لعبة بلس' }, price: 10, active: true,
    }],
  };
}

test('active VELVET PLUS resolves from API data without static metadata and keeps media and product paths', (t) => {
  t.after(() => applyDynamicCatalog(null, null));
  const curated = velvetBrands.filter((brand) => curatedSlugs.includes(brand.slug));
  const brands = [
    ...curated.map((brand, index) => fixtureBrand(brand.slug, `curated-${brand.slug}`, index + 1)),
    fixtureBrand('plus', 'plus-id', 13, {
      heroPoster: '/uploads/plus-poster.png',
      logoUrl: '', heroVideo: '', headerImage: '', menuImage: '',
    }),
  ];
  const catalog = buildDynamicCatalog(fixturePayload(brands), 'https://api.test');
  applyDynamicCatalog(catalog.brands, catalog.products);
  applyPlatformNavigationCategories(catalog.brands);
  applyBrandMenuImages(catalog.brands);

  assert.deepEqual(velvetBrands.map((brand) => brand.slug), [...curatedSlugs, 'plus']);
  const plus = getBrand('plus');
  assert.equal(plus.name.en, 'VELVET PLUS');
  assert.equal(plus.home.order, 13);
  assert.equal(plus.image, 'https://api.test/uploads/plus-poster.png');
  assert.equal(getBrandMedia('plus').poster, 'https://api.test/uploads/plus-poster.png');
  assert.equal(getBrandMenuMedia('plus').poster, 'https://api.test/uploads/plus-poster.png');
  assert.ok(isGeneratedBrandLogo(getBrandLogo('plus', 'en')), 'missing uploaded logo uses the safe generated wordmark');
  assert.equal(plus.categories[0].slug, 'plus-toys');
  assert.equal(plus.categories[0].subs[0].slug, 'plus-games');
  assert.deepEqual(filterProducts({ brand: 'plus', search: '', shopping: [] }).map((product) => product.slug), ['plus-toy']);
});

test('new API brands are generic, ordered, and duplicate slugs are kept only once', (t) => {
  t.after(() => applyDynamicCatalog(null, null));
  const catalog = buildDynamicCatalog({
    brands: [
      fixtureBrand('nova', 'nova-late', 20),
      fixtureBrand('plus', 'plus-id', 13),
      fixtureBrand('nova', 'nova-duplicate', 19),
      fixtureBrand('orbit', 'orbit-id', 14, { heroPoster: '', logoUrl: '', heroVideo: '' }),
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  applyDynamicCatalog(catalog.brands, catalog.products);
  assert.deepEqual(velvetBrands.map((brand) => brand.slug), ['plus', 'orbit', 'nova']);
  assert.equal(velvetBrands.filter((brand) => brand.slug === 'nova').length, 1);
  assert.equal(getBrand('orbit').categories.length, 0, 'a brand without products or categories remains recognized');
  assert.ok(getBrand('orbit').image, 'optional media absence retains the existing safe presentation fallback');
});

test('API sortOrder zero is honored while preserving curated presentation metadata and relative order', (t) => {
  t.after(() => applyDynamicCatalog(null, null));
  const catalog = buildDynamicCatalog({
    brands: [
      fixtureBrand('plus', 'plus-id', 0),
      ...curatedSlugs.map((slug, index) => fixtureBrand(slug, `${slug}-id`, (index + 1) * 10)),
      fixtureBrand('nova', 'nova-id', 130),
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  applyDynamicCatalog(catalog.brands, catalog.products);

  assert.deepEqual(velvetBrands.map((brand) => brand.slug), ['plus', ...curatedSlugs, 'nova']);
  assert.equal(getBrand('baby').home.order, 1, 'curated display metadata is not overwritten by API ordering');
  assert.equal(getBrand('plus').home.order, 0, 'zero remains a valid API sortOrder');
});

test('inactive API brands stay hidden and an explicit empty list does not restore static brands', (t) => {
  t.after(() => applyDynamicCatalog(null, null));
  const catalog = buildDynamicCatalog({
    brands: [
      fixtureBrand('baby', 'baby-id', 1),
      fixtureBrand('plus', 'plus-id', 13),
      { ...fixtureBrand('archived', 'archived-id', 14), active: false },
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  applyDynamicCatalog(catalog.brands, catalog.products);
  assert.deepEqual(velvetBrands.map((brand) => brand.slug), ['baby', 'plus']);
  assert.equal(getBrand('archived'), null);

  const empty = buildDynamicCatalog({ brands: [], categories: [], products: [] }, 'https://api.test');
  assert.deepEqual(empty.brands, []);
  applyDynamicCatalog(empty.brands, empty.products);
  assert.deepEqual(velvetBrands, []);

  const legacy = buildDynamicCatalog({ categories: [], products: [] }, 'https://api.test');
  assert.equal(legacy, null);
  applyDynamicCatalog(null, null);
  assert.deepEqual(velvetBrands.map((brand) => brand.slug), curatedSlugs, 'only a legacy payload with no brand collection uses the static fallback');
});
