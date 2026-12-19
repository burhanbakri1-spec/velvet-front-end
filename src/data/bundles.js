/**
 * Velvet Product Bundles — storefront data layer.
 *
 * Public, server-authoritative endpoints (tenant headers via storefrontFetch):
 *   GET /api/bundles?includeUnavailable=1[&brand=<slug>]  published bundles only
 *   GET /api/bundles/:slug                                one published bundle
 * Prices, savings and availability always come from the server. Component
 * imagery and Arabic names come from the real catalog products the bundle
 * references; no placeholder imagery is ever invented.
 */

import { parseJsonResponse, storefrontFetch, isStorefrontApiConfigured } from './apiClient.js';
import { getProductBySlug } from './velvetCatalog.js';

function customGalleryImages(raw) {
  return Array.isArray(raw?.galleryImages)
    ? raw.galleryImages.map((url) => (typeof url === 'string' ? url.trim() : '')).filter(Boolean)
    : [];
}

function component(item, locale) {
  const product = getProductBySlug(item.slug);
  const nameEn = item.productName || product?.name?.en || product?.name || '';
  const nameAr = product?.name?.ar || '';
  const name = locale === 'ar' ? (nameAr || nameEn) : (nameEn || nameAr);
  return {
    id: item.id,
    productId: item.productId,
    slug: item.slug,
    name,
    quantity: Math.max(1, Number(item.quantity) || 1),
    unitPrice: Number(item.unitPrice ?? item.basePrice ?? 0),
    lineTotal: Number(item.lineTotal ?? 0),
    available: item.available !== false,
    stock: item.componentStock ?? null,
    image: product?.image || product?.images?.[0] || '',
    href: product?.slug ? `/products/${product.slug}` : '',
  };
}

/** Customer-facing view of a public bundle for the given locale. */
/** Case-insensitive match of a bundle view against a storefront search string (names, slug, description, component names). */
export function bundleMatchesSearch(bundle, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return true;
  const haystack = [bundle.nameEn, bundle.nameAr, bundle.name, bundle.slug, bundle.description, ...(bundle.items || []).map((item) => item.name)]
    .filter(Boolean).join(' ').toLowerCase();
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

export function toBundleView(raw, locale = 'en') {
  const items = (raw.items || []).map((item) => component(item, locale));
  const nameEn = raw.name || '';
  const nameAr = raw.nameAr || '';
  const name = locale === 'ar' ? (nameAr || nameEn) : (nameEn || nameAr);
  const description = locale === 'ar' ? (raw.descriptionAr || raw.description || '') : (raw.description || raw.descriptionAr || '');
  const galleryImages = customGalleryImages(raw);
  const image = raw.imageUrl || galleryImages[0] || items.find((entry) => entry.image)?.image || '';
  const price = Number(raw.finalPrice ?? raw.fixedPrice ?? 0);
  const original = Number(raw.originalPrice || raw.subtotal || 0);
  const savings = Math.max(0, Number(raw.savings ?? (original - price)) || 0);
  const availableUnits = raw.availableUnits == null ? null : Math.max(0, Number(raw.availableUnits));
  // The server decides purchasability (saleState/purchasable). Older payloads fall back to `available`.
  const saleState = raw.saleState || (raw.available === false ? 'sold_out' : 'available');
  const comingSoon = saleState === 'coming_soon';
  const purchasable = raw.purchasable !== undefined ? raw.purchasable === true : (raw.available !== false && (availableUnits == null || availableUnits > 0));
  return {
    id: raw.id || raw.bundleId,
    slug: raw.slug,
    name,
    nameEn,
    nameAr,
    description,
    image,
    galleryImages,
    price,
    // Component prices are incomplete while a bundle is coming soon: show only the approved bundle price.
    original: !comingSoon && original > price ? original : 0,
    savings: comingSoon ? 0 : savings,
    availableUnits,
    saleState,
    comingSoon,
    purchasable,
    available: purchasable,
    brandSlug: raw.brandSlug || '',
    ribbon: locale === 'ar' ? (raw.ribbonTextAr || raw.ribbonText || '') : (raw.ribbonText || raw.ribbonTextAr || ''),
    items,
    componentImages: items.filter((entry) => entry.image).map((entry) => entry.image),
  };
}

export async function fetchBundles(brandSlug = '') {
  if (!isStorefrontApiConfigured()) return [];
  const brandQuery = brandSlug ? `&brand=${encodeURIComponent(brandSlug)}` : '';
  const response = await storefrontFetch(`/api/bundles?includeUnavailable=1${brandQuery}`);
  if (!response.ok) return [];
  const list = await parseJsonResponse(response);
  return Array.isArray(list) ? list : [];
}

export async function fetchBundle(slug) {
  if (!isStorefrontApiConfigured()) return null;
  const response = await storefrontFetch(`/api/bundles/${encodeURIComponent(slug)}`);
  if (!response.ok) return null;
  return parseJsonResponse(response);
}
