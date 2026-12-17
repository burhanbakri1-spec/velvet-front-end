import { getProductBadgeFields } from './productBadge.js';
import { readCanonicalName } from './products.js';
import { aboutSections, newsCategories, newsItems } from './company.js';
import { homeCategories, productCategories, products } from './products.js';
import { buildDynamicCatalog } from './dynamicCatalog.js';
import { attachReadableLogoSamples } from './brandPresentationColor.js';
import {
  applyDynamicCatalog,
  applyFilterDefinitions,
  curatedBrandSlugs,
  getBrand,
  getBrandMedia,
  getCategory,
  getProductTaxonomy,
  getSubcategory,
  velvetProducts,
} from './velvetCatalog.js';
import { applyVlogContent } from './vlogs.js';
import { translations } from '../i18n/translations.js';
import { applyDisplayPriority } from './displayPriority.js';

const websiteMedia = new Map();
const brandAboutContent = new Map();
/** Independent Mega Menu preview images (brand.{slug}.menuImage / brand.menuImage). */
const brandMenuImages = new Map();

/**
 * Normalize legacy PLAY-as-company identity in About (and related) copy without
 * touching legitimate "play" verbs or the VELVET PLAY sub-brand phrasing.
 */
export function normalizeVelvetIdentityCopy(text) {
  if (text == null || text === '') return text;
  return String(text)
    .replace(/\bMeet the PLAY team\b/gi, 'Meet the VELVET team')
    .replace(/\bthe PLAY team\b/gi, 'the VELVET team')
    .replace(/\bat PLAY\b/g, 'at VELVET')
    .replace(/\bfrom PLAY\b/g, 'from VELVET')
    .replace(/\bby PLAY\b/g, 'by VELVET')
    .replace(/\bPLAY begins\b/g, 'VELVET begins')
    .replace(/\bPLAY makes\b/g, 'VELVET makes')
    .replace(/\bPLAY creates\b/g, 'VELVET creates')
    .replace(/\bPLAY believes\b/g, 'VELVET believes')
    .replace(/^PLAY\b/, 'VELVET')
    .replace(/\bWhy we play\b/g, 'Why VELVET')
    .replace(/\bPlay it forward\b/g, 'For tomorrow');
}

export const getPlatformMedia = (key, fallback = '') => websiteMedia.get(key) || fallback;

export function applyBrandMenuImages(platformBrands = []) {
  brandMenuImages.clear();
  if (!Array.isArray(platformBrands)) return;
  for (const brand of platformBrands) {
    const slug = String(brand?.slug || '').trim();
    const url = String(brand?.menuImage || '').trim();
    if (slug && url) brandMenuImages.set(slug, url);
  }
}

function resolveCatalogBrand(platformBrand) {
  const raw = String(platformBrand?.slug || '').trim();
  if (!raw) return null;
  return getBrand(raw) || getBrand(raw.replace(/^velvet-/, '')) || null;
}

function cloneNavCategories(categories = []) {
  return (Array.isArray(categories) ? categories : []).map((category) => ({
    ...category,
    name: category?.name ? { ...category.name } : { en: '', ar: '' },
    description: category?.description ? { ...category.description } : { en: '', ar: '' },
    subs: (category?.subs || []).map((sub) => ({
      ...sub,
      name: sub?.name ? { ...sub.name } : { en: '', ar: '' },
    })),
  }));
}

/**
 * Storefront navigation must follow CPanel Main Categories when platform brands
 * are present. applyDynamicCatalog keeps workbook taxonomy for media merge;
 * this replaces brand.categories with the platform tree (brandId → brands[].slug).
 * Empty mains (zero products) remain visible.
 */
export function applyPlatformNavigationCategories(platformBrands = []) {
  if (!Array.isArray(platformBrands) || platformBrands.length === 0) return;
  for (const platformBrand of platformBrands) {
    const brand = resolveCatalogBrand(platformBrand);
    if (!brand) continue;
    brand.categories = cloneNavCategories(platformBrand.categories);
  }
}

/** Restore platform category paths cleared when workbook taxonomy lacked the slug. */
export function reconcilePlatformProductPaths(platformProducts = []) {
  if (!Array.isArray(platformProducts) || platformProducts.length === 0) return;
  const byId = new Map(platformProducts.map((product) => [String(product.id || ''), product]));
  for (const product of velvetProducts) {
    if (getProductTaxonomy(product.id)) continue;
    const source = byId.get(String(product.id || ''));
    const path = source?.velvetPath;
    if (!path?.brandId || !path.categoryId) continue;
    const brand = getBrand(path.brandId) || getBrand(String(path.brandId).replace(/^velvet-/, ''));
    if (!brand) continue;
    const category = getCategory(brand.slug, path.categoryId);
    if (!category) continue;
    const sub = path.subcategoryId
      ? getSubcategory(brand.slug, path.categoryId, path.subcategoryId)
      : null;
    product.brandId = brand.slug;
    product.categoryId = category.slug;
    product.categorySlug = category.slug;
    product.category = category.name?.en || product.category || '';
    product.subcategoryId = sub ? sub.slug : '';
    product.velvetPath = {
      brandId: brand.slug,
      categoryId: category.slug,
      subcategoryId: sub ? sub.slug : '',
    };
  }
}

/**
 * Mega Menu large preview for a VELVET brand.
 * Prefer brand.{slug}.menuImage, then existing getBrandMedia poster fallback.
 * Never falls back to another brand's menuImage.
 */
export function getBrandMenuMedia(brandSlug) {
  if (!brandSlug) return { poster: '' };
  const brand = getBrand(brandSlug);
  const dedicated = [
    brandMenuImages.get(brandSlug),
    brand?.menuImage,
    getPlatformMedia(`brand.${brandSlug}.menuImage`, ''),
  ]
    .map((url) => String(url || '').trim())
    .filter(Boolean)[0] || '';

  if (dedicated) return { poster: dedicated };

  const fallback = getBrandMedia(brandSlug);
  return { poster: fallback.poster || '' };
}

export function getPlatformBrandAbout(brandSlug) {
  return brandAboutContent.get(brandSlug) || null;
}

function ensureBrandAboutEntry(brandSlug) {
  if (!brandAboutContent.has(brandSlug)) {
    brandAboutContent.set(brandSlug, {
      eyebrow: { en: '', ar: '' },
      title: { en: '', ar: '' },
      description: { en: '', ar: '' },
    });
  }
  return brandAboutContent.get(brandSlug);
}

export const platformContentConfig = (env = import.meta.env || {}) => ({
  enabled: String(env.VITE_IGROUP_CONTENT_ENABLED || '').toLowerCase() === 'true',
  apiUrl: String(env.VITE_IGROUP_API_URL || '').replace(/\/$/, ''),
  companyId: String(env.VITE_IGROUP_COMPANY_ID || ''),
  siteId: String(env.VITE_IGROUP_SITE_ID || ''),
});

const absoluteUrl = (value, apiUrl) => {
  if (!value) return '';
  try { return new URL(value, `${apiUrl}/`).toString(); } catch { return ''; }
};

const localized = (value, locale, fallback = '') => String(value?.[locale] ?? value?.en ?? fallback);

const galleryItemUrl = (item, apiUrl) => {
  if (typeof item === 'string') return absoluteUrl(item, apiUrl);
  if (!item || typeof item !== 'object') return '';
  return absoluteUrl(item.url || item.image || item.src || '', apiUrl);
};

/**
 * Gallery image ids come from the payload's `galleryItems` (real gallery image
 * ids) whenever it is present; the URL list in `gallery` stays authoritative for
 * order. Without `galleryItems` the legacy URL-only list keeps empty ids so an
 * id is never invented from a filename.
 */
function mapPlatformGalleryItems(product, apiUrl) {
  if (Array.isArray(product.galleryItems)) {
    return product.galleryItems.map((item) => {
      if (!item || typeof item !== 'object') return null;
      const url = absoluteUrl(item.url || item.image || item.src || '', apiUrl);
      return url ? { id: String(item.id ?? ''), url, sortOrder: Number(item.sortOrder ?? 0) || 0 } : null;
    }).filter(Boolean);
  }
  return (product.gallery || []).map((item) => {
    const url = galleryItemUrl(item, apiUrl);
    if (!url) return null;
    if (typeof item === 'string') return { id: '', url };
    return { id: String(item?.id || item?.galleryImageId || ''), url };
  }).filter(Boolean);
}

export function mapPlatformCategory(category, apiUrl, heroVideos = {}) {
  return {
    id: category.id,
    slug: category.slug,
    nameEn: localized(category.name, 'en'),
    nameAr: localized(category.name, 'ar'),
    name: { en: localized(category.name, 'en'), ar: localized(category.name, 'ar') },
    descriptionEn: localized(category.description, 'en'),
    descriptionAr: localized(category.description, 'ar'),
    heroImage: absoluteUrl(category.image, apiUrl),
    heroVideo: absoluteUrl(category.heroVideo || heroVideos[category.slug], apiUrl),
    sortOrder: Number(category.sortOrder || 0),
  };
}

export function mapPlatformProduct(product, categories, apiUrl) {
  const category = categories.find((item) => item.id === product.categoryId);
  return {
    id: product.id,
    slug: product.slug,
    sku: product.sku,
    active: product.active,
    visible: product.visible,
    published: product.published,
    available: product.available,
    status: product.status,
    name: readCanonicalName(product.name, 'en'),
    nameAr: readCanonicalName(product.name, 'ar'),
    category: category?.nameEn || '',
    categoryId: product.categoryId,
    categorySlug: category?.slug || '',
    price: Number(product.price || 0),
    originalPrice: product.originalPrice == null ? null : Number(product.originalPrice),
    shortDescription: localized(product.shortDescription, 'en'),
    shortDescriptionAr: localized(product.shortDescription, 'ar'),
    description: localized(product.description, 'en'),
    descriptionAr: localized(product.description, 'ar'),
    badge: localized(product.badge, 'en'),
    badgeAr: localized(product.badge, 'ar'),
    availability: localized(product.availability, 'en', 'In stock'),
    availabilityAr: localized(product.availability, 'ar', 'متوفر'),
    image: absoluteUrl(product.image, apiUrl),
    hoverImage: absoluteUrl(product.hoverImage || product.image, apiUrl),
    gallery: (product.gallery || []).map((item) => galleryItemUrl(item, apiUrl)).filter(Boolean),
    galleryItems: mapPlatformGalleryItems(product, apiUrl),
    slideTitles: Array.isArray(product.slideTitles) ? product.slideTitles : [],
    slideTitleFallbacks: Array.isArray(product.slideTitleFallbacks) ? product.slideTitleFallbacks : [],
    usageVideo: absoluteUrl(product.usageVideo, apiUrl),
    usageVideoPoster: absoluteUrl(product.usageVideoPoster, apiUrl),
    options: (product.options || []).map((option) => ({
      name: localized(option.name, 'en'),
      nameAr: localized(option.name, 'ar'),
      values: (option.values || []).map((value) => ({
        label: localized(value.label, 'en'),
        labelAr: localized(value.label, 'ar'),
        color: value.color || '',
        priceDelta: Number(value.priceDelta || 0),
        image: absoluteUrl(value.image, apiUrl),
      })),
    })),
    ...getProductBadgeFields(product),
    sortOrder: Number(product.sortOrder || 0),
  };
}

function setTranslation(locale, key, value) {
  const path = key.replace(/^copy\./, '').split('.').filter(Boolean);
  if (!path.length) return;
  let target = translations[locale];
  for (const part of path.slice(0, -1)) {
    if (!target?.[part] || typeof target[part] !== 'object') return;
    target = target[part];
  }
  const leaf = path.at(-1);
  if (Object.prototype.hasOwnProperty.call(target || {}, leaf)) {
    const next = locale === 'en' && path[0] === 'about'
      ? normalizeVelvetIdentityCopy(value)
      : value;
    target[leaf] = next;
  }
}

function mapLegacyVlogMediaItem(item, apiUrl) {
  const key = String(item.sectionKey || '');
  const imageUrl = absoluteUrl(item.image || item.fallbackImage, apiUrl);
  const videoUrl = absoluteUrl(item.video, apiUrl);
  const videoMatch = key.match(/^vlog\.video\.(.+)$/);
  const postMatch = key.match(/^vlog\.post\.(.+)$/);
  if (videoMatch && (videoUrl || imageUrl)) {
    return {
      kind: 'video',
      entry: {
        id: videoMatch[1],
        slug: videoMatch[1],
        title: item.title?.en || item.label || '',
        titleAr: item.title?.ar || item.title?.en || item.label || '',
        body: item.description?.en || '',
        bodyAr: item.description?.ar || item.description?.en || '',
        category: item.groupKey || '',
        categoryAr: item.groupKey || '',
        video: videoUrl,
        poster: imageUrl,
      },
    };
  }
  if (postMatch && (imageUrl || item.title)) {
    return {
      kind: 'post',
      entry: {
        id: postMatch[1],
        slug: postMatch[1],
        title: item.title?.en || item.label || '',
        titleAr: item.title?.ar || item.title?.en || item.label || '',
        body: item.description?.en || '',
        bodyAr: item.description?.ar || item.description?.en || '',
        category: item.groupKey || '',
        categoryAr: item.groupKey || '',
        image: imageUrl,
      },
    };
  }
  return null;
}

function mapPlatformVlogItem(item, apiUrl) {
  const titleSource = item.title || item.name || {};
  const descSource = item.description || item.body || item.shortDescription || {};
  const mediaType = String(item.mediaType || item.type || '').toLowerCase();
  const video = absoluteUrl(item.videoUrl || item.video, apiUrl);
  const poster = absoluteUrl(item.posterUrl || item.poster, apiUrl);
  const image = absoluteUrl(item.imageUrl || item.image || item.thumbnail || item.coverImage, apiUrl);
  const linkRaw = item.link || item.url || '';
  const link = linkRaw ? (absoluteUrl(linkRaw, apiUrl) || linkRaw) : '';
  return {
    id: String(item.id || item.slug || ''),
    slug: String(item.slug || item.id || ''),
    mediaType,
    title: localized(titleSource, 'en'),
    titleAr: localized(titleSource, 'ar'),
    body: localized(descSource, 'en'),
    bodyAr: localized(descSource, 'ar'),
    category: localized(item.category, 'en') || String(item.groupKey || item.categoryKey || ''),
    categoryAr: localized(item.category, 'ar') || String(item.groupKey || item.categoryKey || ''),
    video,
    poster: poster || (video ? image : ''),
    image: image || poster,
    link,
  };
}

function partitionPlatformVlogs(items, apiUrl) {
  const videos = [];
  const posts = [];
  for (const item of items) {
    if (item.isActive === false) continue;
    const mapped = mapPlatformVlogItem(item, apiUrl);
    const kind = mapped.mediaType || String(item.type || item.mediaType || '').toLowerCase();
    if (kind === 'image' || kind === 'post' || kind === 'story') posts.push(mapped);
    else if (kind === 'video') videos.push(mapped);
    else if (mapped.video) videos.push(mapped);
    else if (mapped.image || mapped.title) posts.push(mapped);
  }
  return { videos, posts };
}

function resolveVlogPayload(payload) {
  const nested = payload?.content && typeof payload.content === 'object' ? payload.content : null;
  return {
    vlogs: Array.isArray(payload?.vlogs) ? payload.vlogs : (Array.isArray(nested?.vlogs) ? nested.vlogs : null),
    vlogHero: payload?.vlogHero || nested?.vlogHero || null,
  };
}

function applyVlogHero(hero, apiUrl) {
  if (!hero || typeof hero !== 'object') return;
  const video = absoluteUrl(hero.videoUrl || hero.video || hero.heroVideo, apiUrl);
  const poster = absoluteUrl(hero.posterUrl || hero.poster || hero.image || hero.heroPoster, apiUrl);
  if (video) websiteMedia.set('vlogs.hero.video', video);
  if (poster) websiteMedia.set('vlogs.hero.poster', poster);
}

function applyVlogData(payload, apiUrl) {
  const { vlogs, vlogHero } = resolveVlogPayload(payload);
  let videos = [];
  let posts = [];

  if (Array.isArray(vlogs)) {
    ({ videos, posts } = partitionPlatformVlogs(vlogs, apiUrl));
  } else {
    for (const item of payload.media || []) {
      const mapped = mapLegacyVlogMediaItem(item, apiUrl);
      if (mapped?.kind === 'video') videos.push(mapped.entry);
      if (mapped?.kind === 'post') posts.push(mapped.entry);
    }
  }

  applyVlogContent({ videos, posts });
  applyVlogHero(vlogHero, apiUrl);
}

function applyStructuredContent(payload, apiUrl) {
  for (const item of payload.texts || []) {
    if (item.key.startsWith('copy.')) {
      setTranslation('en', item.key, item.values?.en || '');
      setTranslation('ar', item.key, item.values?.ar || item.values?.en || '');
      continue;
    }
    const brandAboutMatch = item.key.match(/^brand\.([^.]+)\.about\.(eyebrow|title|description)$/);
    if (brandAboutMatch) {
      const entry = ensureBrandAboutEntry(brandAboutMatch[1]);
      entry[brandAboutMatch[2]].en = item.values?.en || '';
      entry[brandAboutMatch[2]].ar = item.values?.ar || item.values?.en || '';
      continue;
    }
    const aboutMatch = item.key.match(/^about\.(\d+)\.(title|eyebrow|paragraph1|paragraph2)$/);
    if (aboutMatch && aboutSections[Number(aboutMatch[1])]) {
      const section = aboutSections[Number(aboutMatch[1])];
      const field = aboutMatch[2];
      if (field.startsWith('paragraph')) {
        const index = Number(field.slice(-1)) - 1;
        section.paragraphs[index] = normalizeVelvetIdentityCopy(item.values?.en || '');
        section.paragraphsAr[index] = item.values?.ar || item.values?.en || '';
      } else {
        section[field] = normalizeVelvetIdentityCopy(item.values?.en || '');
        section[`${field}Ar`] = item.values?.ar || item.values?.en || '';
      }
      continue;
    }
    const newsMatch = item.key.match(/^news\.(\d+)\.(title|category|date)$/);
    if (newsMatch && newsItems[Number(newsMatch[1])]) {
      const itemIndex = Number(newsMatch[1]);
      const field = newsMatch[2];
      const entry = newsItems[itemIndex];
      if (field === 'title') {
        entry.title = item.values?.en || entry.title;
        entry.titleAr = item.values?.ar || item.values?.en || entry.titleAr;
      } else if (field === 'category') {
        entry.category = item.values?.en || entry.category;
        entry.categoryAr = item.values?.ar || item.values?.en || entry.categoryAr;
      } else if (field === 'date' && (item.values?.en || item.values?.ar)) {
        entry.date = item.values?.en || item.values?.ar;
      }
    }
  }
  for (const item of payload.media || []) {
    const key = String(item.sectionKey || '');
    const imageUrl = absoluteUrl(item.image || item.fallbackImage, apiUrl);
    const videoUrl = absoluteUrl(item.video, apiUrl);
    if (imageUrl) websiteMedia.set(key, imageUrl);
    if (videoUrl) websiteMedia.set(key.endsWith('.video') ? key : `${key}.video`, videoUrl);
    const productUsageVideo = key.match(/^product\.([^.]+)\.usageVideo$/);
    if (productUsageVideo && videoUrl) websiteMedia.set(`product.${productUsageVideo[1]}.usageVideo`, videoUrl);
    const aboutMatch = key.match(/^about\.(\d+)\.image$/);
    const newsMatch = key.match(/^news\.(\d+)\.image$/);
    if (aboutMatch && aboutSections[Number(aboutMatch[1])] && imageUrl) aboutSections[Number(aboutMatch[1])].image = imageUrl;
    if (newsMatch && newsItems[Number(newsMatch[1])] && imageUrl) newsItems[Number(newsMatch[1])].image = imageUrl;
  }

  applyVlogData(payload, apiUrl);
}

export function applyPlatformContent(payload, apiUrl) {
  if (!payload?.site || !Array.isArray(payload.categories) || !Array.isArray(payload.products)) throw new Error('The platform content response is invalid.');
  websiteMedia.clear();
  brandAboutContent.clear();
  brandMenuImages.clear();
  const heroVideos = {};
  for (const item of payload.media || []) {
    const match = String(item.sectionKey || '').match(/^category\.([^.]+)\.heroVideo$/);
    if (match && item.video) heroVideos[match[1]] = item.video;
  }
  const categories = payload.categories.map((item) => mapPlatformCategory(item, apiUrl, heroVideos)).sort((a, b) => a.sortOrder - b.sortOrder);
  const all = { id: 'all', slug: 'all', nameEn: 'All Products', nameAr: 'كل المنتجات', name: { en: 'All Products', ar: 'كل المنتجات' } };
  const mappedProducts = payload.products.map((item) => mapPlatformProduct(item, categories, apiUrl)).sort((a, b) => a.sortOrder - b.sortOrder);
  productCategories.splice(0, productCategories.length, all, ...categories);
  products.splice(0, products.length, ...mappedProducts);
  homeCategories.splice(0, homeCategories.length, ...categories.slice(0, 5).map((category, index) => ({
    ...category,
    home: { order: index + 1, kickerEn: category.descriptionEn, kickerAr: category.descriptionAr, palette: ['#ff7c28', '#ffcf45', '#8f281d'], scene: 'mini' },
  })));
  // The dynamic VELVET hierarchy is authoritative when the payload carries a
  // brand collection. An omitted collection retains legacy static fallback;
  // an explicit empty array must not resurrect brands hidden by the API.
  applyFilterDefinitions(payload);
  const dynamic = buildDynamicCatalog(payload, apiUrl);
  applyDynamicCatalog(dynamic?.brands || null, dynamic?.products || null);
  // Navigation SoT: CPanel mains/subs via brandId→brands[].slug (not workbook-only).
  applyPlatformNavigationCategories(dynamic?.brands || []);
  reconcilePlatformProductPaths(dynamic?.products || []);
  applyBrandMenuImages(dynamic?.brands || []);
  applyDisplayPriority(payload);
  applyStructuredContent(payload, apiUrl);
  newsCategories.splice(0, newsCategories.length, { id: 'all', en: 'All', ar: 'الكل' }, ...[...new Set(newsItems.map((item) => item.category))].map((category) => {
    const item = newsItems.find((entry) => entry.category === category);
    return { id: category.toLowerCase().replace(/\s+/g, '-'), en: category, ar: item.categoryAr };
  }));
  return payload.site;
}

export async function bootstrapPlatformContent({ env = import.meta.env || {}, locale } = {}) {
  const config = platformContentConfig(env);
  if (!config.enabled) return { enabled: false, site: null };
  if (!config.apiUrl || !config.companyId || !config.siteId) throw new Error('Platform content integration is enabled but its tenant configuration is incomplete.');
  const selectedLocale = locale || window.localStorage.getItem('play-language') || 'ar';
  const response = await fetch(`${config.apiUrl}/api/storefront/content?locale=${encodeURIComponent(selectedLocale)}`, {
    headers: { 'X-Company-Id': config.companyId, 'X-Site-Id': config.siteId },
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.message || `Platform content request failed (${response.status}).`);
  }
  const payload = await response.json();
  if (payload.site?.companyId !== config.companyId || payload.site?.id !== config.siteId) throw new Error('The platform returned content for a different tenant or site.');
  // Resolve logo samples before the first paint so new brand tabs do not
  // flash the old shared fallback and then change color.
  await attachReadableLogoSamples(payload.brands, { skipSlugs: curatedBrandSlugs, apiUrl: config.apiUrl });
  return { enabled: true, site: applyPlatformContent(payload, config.apiUrl) };
}
