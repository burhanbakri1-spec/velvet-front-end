// Brand banner-tab colors.
//
// Approved brands keep the palettes in velvetCatalog BRAND_SHOWCASE. This module
// only resolves a palette for a brand that does not have one. The same palette
// array is the storefront source of truth: palette[2] is the notebook tab fill
// (--c3), and palette[0] is the accent.
//
// Order of precedence:
//   1. An explicit color on the brand payload (API / CPanel), when one is sent.
//   2. A deterministic color read from the brand logo.
//   3. A fixed-tone fallback hue chosen from the brand slug.
//
// Colors are pure functions of the brand identity, an explicit color, or logo
// pixels. They do not depend on list position or a random generator.

const EXPLICIT_COLOR_FIELDS = ['tabColor', 'brandColor', 'themeColor', 'primaryColor', 'accent', 'color'];

// Fallback hue wheel. The slug picks one of 72 hues (5 degree steps) and the
// muddy yellow-green band is skipped. Saturation and lightness are fixed, so
// every fallback tab is the same softened tone as a logo-derived tab. The salt
// is a fixed constant of this palette, chosen so the current new brands
// (velvet-mom, plus, velvet-bundles) land at least 60 degrees apart from each
// other and from the logo-derived hues of Mom and Plus. Changing it re-colors
// every fallback brand, so treat it as part of the palette.
const FALLBACK_HUE_STEPS = 72;
const FALLBACK_SALT = 'tab150:';

function hashIdentity(value) {
  const text = `${FALLBACK_SALT}${String(value || '')}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function hexByte(value) {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
}

export function rgbHex(r, g, b) {
  return `#${hexByte(r)}${hexByte(g)}${hexByte(b)}`;
}

export function normalizeHex(value) {
  const match = String(value || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return '';
  const raw = match[1];
  const hex = raw.length === 3 ? raw.split('').map((channel) => channel + channel).join('') : raw;
  return `#${hex.toLowerCase()}`;
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

export function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = hue / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function isIgnoredLogoPixel(r, g, b, a) {
  if (a < 200) return true;
  const { s, l } = rgbToHsl(r, g, b);
  if (l >= 0.9 && s <= 0.2) return true;
  if (l <= 0.08) return true;
  if (s < 0.18) return true;
  if (l >= 0.86) return true;
  return false;
}

function isNeutralHex(hex) {
  const channels = hexToRgb(hex);
  if (!channels) return true;
  const { s, l } = rgbToHsl(...channels);
  return s < 0.08 || l > 0.96 || l < 0.05;
}

function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

// Spread a pixel across the two nearest hue bins so a color sitting on a bin
// edge cannot flip the winner when decoding differs by a fraction of a degree.
function addHueWeight(bins, hue, weight) {
  const scaled = (hue / 360) * bins.length;
  const index = Math.floor(scaled) % bins.length;
  const fraction = scaled - Math.floor(scaled);
  bins[index] += (1 - fraction) * weight;
  bins[(index + 1) % bins.length] += fraction * weight;
}

function representativeHue(pixels) {
  const bins = new Array(24).fill(0);
  let counted = 0;
  for (const pixel of pixels) {
    const [r, g, b, a = 255] = pixel;
    if (isIgnoredLogoPixel(r, g, b, a)) continue;
    const { h, s, l } = rgbToHsl(r, g, b);
    let weight = 1;
    if (l < 0.16) weight = 0.55;
    if (s > 0.88 && l > 0.5 && h >= 40 && h <= 100) weight *= 0.35;
    addHueWeight(bins, h, weight);
    counted += 1;
  }
  if (!counted) return null;
  let winner = 0;
  for (let i = 1; i < bins.length; i += 1) if (bins[i] > bins[winner]) winner = i;
  return (winner + 0.5) * (360 / bins.length);
}

function paletteFromHue(hue) {
  const sat = 0.46;
  const deep = hslToRgb(hue, 0.4, 0.34);
  const mid = hslToRgb(hue, sat, 0.56);
  const tab = hslToRgb(hue, sat, 0.66);
  return [rgbHex(...deep), rgbHex(...mid), rgbHex(...tab)];
}

export function hueFromLogoPixels(pixels) {
  if (!Array.isArray(pixels) || pixels.length === 0) return null;
  return representativeHue(pixels);
}

export function paletteFromLogoPixels(pixels) {
  const hue = hueFromLogoPixels(pixels);
  return hue == null ? null : paletteFromHue(hue);
}

function companionsFor(hex, { exactTab = false } = {}) {
  const channels = hexToRgb(hex);
  if (!channels) return null;
  const { h } = rgbToHsl(...channels);
  const palette = paletteFromHue(h);
  if (exactTab) palette[2] = normalizeHex(hex);
  return palette;
}

export function readExplicitBrandColor(raw) {
  if (!raw || typeof raw !== 'object') return '';
  for (const field of EXPLICIT_COLOR_FIELDS) {
    const hex = normalizeHex(raw[field]);
    if (hex && !isNeutralHex(hex)) return hex;
  }
  return '';
}

export function fallbackHueForIdentity(identity) {
  let hue = (hashIdentity(identity) % FALLBACK_HUE_STEPS) * (360 / FALLBACK_HUE_STEPS);
  if (hue >= 60 && hue < 110) hue += 60;
  return hue;
}

export function fallbackPaletteForIdentity(identity) {
  return paletteFromHue(fallbackHueForIdentity(identity));
}

export function resolveBrandPalette(raw) {
  const explicit = readExplicitBrandColor(raw);
  if (explicit) return companionsFor(explicit, { exactTab: true });
  if (Number.isFinite(raw?.logoHue)) return paletteFromHue(raw.logoHue);
  const fromLogo = paletteFromLogoPixels(raw?.logoSamples);
  if (fromLogo) return fromLogo;
  const identity = raw?.slug || raw?.id || raw?.name?.en || raw?.name || 'brand';
  return fallbackPaletteForIdentity(identity);
}

function absoluteLogoUrl(value, apiUrl) {
  const text = String(value || '').trim();
  if (!text) return '';
  try { return new URL(text, apiUrl ? `${apiUrl}/` : undefined).toString(); } catch { return ''; }
}

// Logos are read-only color references. A failed, blocked (CORS), tainted, or
// slow logo resolves to null so the brand uses its slug-keyed fallback hue.
const LOGO_SAMPLE_TIMEOUT_MS = 2500;
const HUE_CACHE_PREFIX = 'velvet.brandTabHue.v1:';
const hueRequests = new Map();

function readCachedHue(url) {
  try {
    const stored = window.localStorage.getItem(HUE_CACHE_PREFIX + url);
    if (stored == null) return null;
    const hue = Number(stored);
    return Number.isFinite(hue) ? hue : null;
  } catch {
    return null;
  }
}

function writeCachedHue(url, hue) {
  try { window.localStorage.setItem(HUE_CACHE_PREFIX + url, String(hue)); } catch { /* Storage may be unavailable. */ }
}

export function sampleLogoPixels(url) {
  if (!url || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), LOGO_SAMPLE_TIMEOUT_MS);
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onerror = () => finish(null);
    image.onload = () => {
      try {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (!width || !height) { finish(null); return; }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.imageSmoothingEnabled = false;
        context.drawImage(image, 0, 0);
        const data = context.getImageData(0, 0, width, height).data;
        const step = Math.max(1, Math.round(Math.max(width, height) / 96));
        const sampled = [];
        for (let y = 0; y < height; y += step) {
          for (let x = 0; x < width; x += step) {
            const offset = (y * width + x) * 4;
            sampled.push([data[offset], data[offset + 1], data[offset + 2], data[offset + 3]]);
          }
        }
        finish(sampled);
      } catch {
        finish(null);
      }
    };
    image.src = url;
  });
}

// One logo request per URL per page load, and none on later loads once the
// derived hue is cached. Upload URLs carry a unique stamp, so a replaced logo
// has a new URL and is read again.
export function resolveLogoHue(url) {
  if (!url) return Promise.resolve(null);
  const cached = readCachedHue(url);
  if (cached != null) return Promise.resolve(cached);
  if (!hueRequests.has(url)) {
    hueRequests.set(url, sampleLogoPixels(url).then((pixels) => {
      const hue = hueFromLogoPixels(pixels);
      if (hue != null) writeCachedHue(url, hue);
      return hue;
    }));
  }
  return hueRequests.get(url);
}

export async function attachReadableLogoSamples(brands, { skipSlugs = new Set(), apiUrl = '' } = {}) {
  if (!Array.isArray(brands) || typeof document === 'undefined') return;
  await Promise.all(brands.map(async (brand) => {
    if (!brand || typeof brand !== 'object') return;
    const slug = String(brand.slug || '').trim().toLowerCase();
    const bare = slug.replace(/^velvet-/, '');
    if (skipSlugs.has(slug) || skipSlugs.has(bare)) return;
    if (readExplicitBrandColor(brand)) return;
    const url = absoluteLogoUrl(brand.logoUrl, apiUrl);
    if (!url) return;
    const hue = await resolveLogoHue(url);
    if (hue != null) brand.logoHue = hue;
  }));
}
