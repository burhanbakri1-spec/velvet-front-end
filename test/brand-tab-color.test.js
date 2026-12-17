import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildDynamicCatalog } from '../src/data/dynamicCatalog.js';
import {
  applyDynamicCatalog,
  getBrand,
  velvetBrands,
} from '../src/data/velvetCatalog.js';
import {
  fallbackHueForIdentity,
  paletteFromLogoPixels,
  resolveBrandPalette,
  rgbToHsl,
} from '../src/data/brandPresentationColor.js';

const APPROVED_TAB_COLORS = {
  baby: '#d9f1e3',
  kids: '#fdecd6',
  play: '#fce4ee',
  build: '#e3f0fa',
  learn: '#e9f5df',
  create: '#fdf2cf',
  games: '#f0e2f8',
  move: '#ddf4f1',
  collect: '#f6ead8',
  plush: '#fde3eb',
  books: '#e4eff9',
  muslim: '#e2f4ea',
};

const repeat = (pixel, count) => Array.from({ length: count }, () => pixel);

// Proportions measured from the live Velvet Mom and Velvet Plus logos.
// White, transparent, and neutral pixels are included so the selector has to reject them.
const momLogoPixels = [
  ...repeat([224, 32, 80, 255], 113),
  ...repeat([240, 160, 16, 255], 81),
  ...repeat([16, 112, 112, 255], 66),
  ...repeat([128, 80, 144, 255], 36),
  ...repeat([248, 248, 248, 255], 400),
  ...repeat([0, 0, 0, 0], 80),
];

const plusLogoPixels = [
  ...repeat([0, 80, 80, 255], 292),
  ...repeat([255, 96, 0, 255], 195),
  ...repeat([255, 255, 255, 255], 500),
  ...repeat([0, 0, 0, 0], 40),
];

function tabHue(palette) {
  const hex = palette[2];
  return rgbToHsl(
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  );
}

function brandPayload(slug, sortOrder, extra = {}) {
  return {
    id: `${slug}-id`,
    slug,
    name: { en: `VELVET ${slug}`, ar: `VELVET ${slug}` },
    sortOrder,
    active: true,
    ...extra,
  };
}

test('approved brand tab colors stay on the curated palettes', (t) => {
  t.after(() => applyDynamicCatalog(null, null));
  const catalog = buildDynamicCatalog({
    brands: [
      brandPayload('velvet-mom', 0, { logoSamples: momLogoPixels, color: '#112233' }),
      ...Object.keys(APPROVED_TAB_COLORS).map((slug, index) => brandPayload(slug, (index + 1) * 10, {
        color: '#ff00aa',
        logoSamples: plusLogoPixels,
      })),
      brandPayload('plus', 200, { logoSamples: plusLogoPixels }),
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  applyDynamicCatalog(catalog.brands, catalog.products);

  for (const [slug, tab] of Object.entries(APPROVED_TAB_COLORS)) {
    assert.equal(getBrand(slug).palette[2], tab, `${slug} tab color changed`);
    assert.equal(getBrand(slug).home.palette[2], tab, `${slug} home tab color changed`);
    assert.equal(getBrand(slug).accent, getBrand(slug).palette[0]);
  }
  assert.notEqual(getBrand('baby').palette[2], '#ff00aa');
});

test('Velvet Mom resolves to a muted rose and Velvet Plus to a balanced teal', () => {
  const mom = paletteFromLogoPixels(momLogoPixels);
  const plus = paletteFromLogoPixels(plusLogoPixels);
  const momHsl = tabHue(mom);
  const plusHsl = tabHue(plus);

  assert.ok(momHsl.h >= 330 || momHsl.h <= 20, `mom hue ${momHsl.h} is not rose`);
  assert.ok(momHsl.s >= 0.3 && momHsl.s <= 0.6, 'mom saturation should be muted, not fluorescent');
  assert.ok(momHsl.l >= 0.55 && momHsl.l <= 0.78, 'mom tab should not be dark or washed out');
  assert.equal(mom[2], '#d0808a');

  assert.ok(plusHsl.h >= 165 && plusHsl.h <= 200, `plus hue ${plusHsl.h} is not teal`);
  assert.ok(plusHsl.s >= 0.3 && plusHsl.s <= 0.6);
  assert.ok(plusHsl.l >= 0.55 && plusHsl.l <= 0.78);
  assert.notEqual(plus[2].toLowerCase(), '#005050');
  assert.equal(plus[2], '#80c6d0');
  assert.notEqual(mom[2], plus[2]);
});

test('explicit API color is the tab color and beats the logo', () => {
  const palette = resolveBrandPalette({
    slug: 'plus',
    color: '#C45B78',
    logoSamples: plusLogoPixels,
  });
  assert.equal(palette[2], '#c45b78');
  assert.notEqual(palette[2], '#80c6d0');
});

test('white, transparent, and neutral logo pixels do not become the tab color', () => {
  const palette = paletteFromLogoPixels([
    ...repeat([255, 255, 255, 255], 800),
    ...repeat([0, 0, 0, 0], 200),
    ...repeat([180, 180, 180, 255], 200),
    ...repeat([20, 90, 160, 255], 40),
  ]);
  const hsl = tabHue(palette);
  assert.ok(hsl.h >= 190 && hsl.h <= 230, `expected a blue tab, got hue ${hsl.h}`);
  assert.ok(hsl.l < 0.9);
});

test('fallback hues keep Mom, Plus, and Bundles visibly apart, even when logos cannot be read', () => {
  const gap = (a, b) => {
    const diff = Math.abs(a - b) % 360;
    return Math.min(diff, 360 - diff);
  };
  const mom = fallbackHueForIdentity('velvet-mom');
  const plus = fallbackHueForIdentity('plus');
  const bundles = fallbackHueForIdentity('velvet-bundles');
  const momLogo = 352.5;
  const plusLogo = 187.5;
  for (const [a, b] of [[mom, plus], [mom, bundles], [plus, bundles], [bundles, momLogo], [bundles, plusLogo]]) {
    assert.ok(gap(a, b) >= 60, `hues ${a} and ${b} are too close`);
  }
  const tab = (slug) => resolveBrandPalette({ slug })[2];
  assert.notEqual(tab('velvet-mom'), tab('plus'));
  assert.equal(tab('velvet-mom'), tab('velvet-mom'));
  for (const slug of ['velvet-mom', 'plus', 'velvet-bundles', 'orbit', 'nova']) {
    const hue = fallbackHueForIdentity(slug);
    assert.ok(hue < 60 || hue >= 110, `${slug} landed in the skipped yellow-green band`);
  }
});

test('a logo with no usable color uses a fallback palette keyed by slug, not list order', () => {
  const first = buildDynamicCatalog({
    brands: [
      brandPayload('orbit', 1),
      brandPayload('nova', 2),
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  const reversed = buildDynamicCatalog({
    brands: [
      brandPayload('nova', 1),
      brandPayload('orbit', 2),
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  const orbitA = first.brands.find((brand) => brand.slug === 'orbit').palette;
  const orbitB = reversed.brands.find((brand) => brand.slug === 'orbit').palette;
  const nova = first.brands.find((brand) => brand.slug === 'nova').palette;
  assert.deepEqual(orbitA, orbitB);
  assert.notEqual(orbitA[2], nova[2]);
  assert.equal(orbitA[2], resolveBrandPalette({ slug: 'orbit' })[2]);
});

test('only the tab slot changes for a new brand; accent and the other palette slots keep their prior values', () => {
  // Values the previous hash assignment produced for these slugs.
  const legacy = {
    'velvet-mom': ['#ffad32', '#ff5f45'],
    plus: ['#ffd0dc', '#fff0c5'],
  };
  const catalog = buildDynamicCatalog({
    brands: [
      brandPayload('velvet-mom', 1, { logoHue: 352.5 }),
      brandPayload('plus', 2, { logoHue: 187.5 }),
    ],
    categories: [],
    products: [],
  }, 'https://api.test');
  for (const brand of catalog.brands) {
    const [first, second] = legacy[brand.slug];
    assert.deepEqual(brand.palette.slice(0, 2), [first, second]);
    assert.equal(brand.accent, first);
    assert.equal(brand.color, first);
    assert.equal(brand.home.accent, first);
    assert.deepEqual(brand.home.palette, brand.palette);
  }
  assert.equal(catalog.brands[0].palette[2], '#d0808a');
  assert.equal(catalog.brands[1].palette[2], '#80c6d0');
});

test('a cached logo hue is reused without any logo request, and a failed read resolves to null', async () => {
  const { resolveLogoHue } = await import('../src/data/brandPresentationColor.js');
  const store = new Map();
  const previous = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
    },
  };
  try {
    store.set('velvet.brandTabHue.v1:https://api.test/uploads/logo.png', '352');
    assert.equal(await resolveLogoHue('https://api.test/uploads/logo.png'), 352);
    assert.equal(await resolveLogoHue(''), null);
  } finally {
    globalThis.window = previous;
    if (previous === undefined) delete globalThis.window;
  }
});

test('logo-derived colors stay stable when sort order and language fields change', () => {
  const english = buildDynamicCatalog({
    brands: [brandPayload('velvet-mom', 0, { logoSamples: momLogoPixels, name: { en: 'VELVET MOM', ar: 'فيلفت مام' } })],
    categories: [],
    products: [],
  }, 'https://api.test');
  const arabicOrder = buildDynamicCatalog({
    brands: [brandPayload('velvet-mom', 90, { logoSamples: momLogoPixels, name: { en: 'VELVET MOM', ar: 'فيلفت مام' } })],
    categories: [],
    products: [],
  }, 'https://api.test');
  assert.deepEqual(english.brands[0].palette, arabicOrder.brands[0].palette);
  assert.deepEqual(english.brands[0].home.palette, english.brands[0].palette);
});

test('brand color resolution does not use random numbers', () => {
  const source = fs.readFileSync(new URL('../src/data/brandPresentationColor.js', import.meta.url), 'utf8');
  assert.equal(source.includes('Math.random'), false);
});

test('static catalog still exposes the approved palettes before any API payload', () => {
  applyDynamicCatalog(null, null);
  assert.deepEqual(
    velvetBrands.map((brand) => [brand.slug, brand.palette[2]]),
    Object.entries(APPROVED_TAB_COLORS),
  );
});
