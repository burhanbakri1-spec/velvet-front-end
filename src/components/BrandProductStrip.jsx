import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../routing/Router';
import { collectProductImages, getProductBadge, getProductName, isFeaturedBadgeLabel } from '../data/products';
import { formatPrice } from '../data/currency';
import { selectBrandStripProducts } from '../data/brandProductStrip';
import { getHomePriority, getShopPriority } from '../data/displayPriority';
import { getBrand, getCategory, velvetProducts } from '../data/velvetCatalog';
import { normalizeStripScroll, selectStripGroupCount } from '../hooks/stripScroll';
import { useBundleList } from '../hooks/useBundles';
import { useI18n } from '../i18n/I18nContext';

const RESUME_DELAY_MS = 3200;

export default function BrandProductStrip({
  brandSlug,
  deckIndex,
  concealed = false,
  categorySlug = '',
  subcategorySlug = '',
  subcategoryName = '',
}) {
  const { copy, locale } = useI18n();
  const arrow = locale === 'ar' ? '←' : '→';
  const source = velvetProducts;
  const scopedByCategory = Boolean(categorySlug);
  const scopedBySubcategory = Boolean(categorySlug && subcategorySlug);
  const priority = scopedBySubcategory ? getShopPriority(brandSlug) : scopedByCategory ? null : getHomePriority(brandSlug);
  const productList = useMemo(
    () => selectBrandStripProducts(source, brandSlug, {
      priority,
      ...(scopedByCategory ? { categorySlug, ...(subcategorySlug ? { subcategorySlug } : {}) } : {}),
    }),
    [source, brandSlug, categorySlug, subcategorySlug, scopedByCategory, priority],
  );
  // Published bundles are brand-level: shown only on the unscoped brand strip, alongside its catalog products.
  const hasBundles = !scopedByCategory && Number(getBrand(brandSlug)?.bundleCount) > 0;
  const { bundles } = useBundleList({ brandSlug, enabled: hasBundles });
  const products = useMemo(() => [
    ...(hasBundles ? bundles : []).map((bundle) => ({
      id: bundle.id,
      bundleSlug: bundle.slug,
      name: bundle.name,
      image: bundle.image,
      price: bundle.price,
      originalPrice: bundle.original || null,
      badge: bundle.savings > 0 ? bundle.savings : 0,
      comingSoon: bundle.comingSoon,
    })),
    ...productList,
  ], [hasBundles, bundles, productList]);
  const [paused, setPaused] = useState(false);
  const resumeTimerRef = useRef(null);

  useEffect(() => () => window.clearTimeout(resumeTimerRef.current), []);

  const pauseForInteraction = () => {
    setPaused(true);
    window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => setPaused(false), RESUME_DELAY_MS);
  };

  if (!brandSlug || products.length === 0) return null;

  const stripGroups = scopedBySubcategory ? 1 : selectStripGroupCount(products.length);
  const brandName = getBrand(brandSlug)?.name?.[locale] || '';
  const categoryName = getCategory(brandSlug, categorySlug)?.name?.[locale] || '';
  const viewAllTo = scopedByCategory
    ? `/products?brand=${encodeURIComponent(brandSlug)}&category=${encodeURIComponent(categorySlug)}${subcategorySlug ? `&subcategory=${encodeURIComponent(subcategorySlug)}` : ''}`
    : hasBundles && productList.length === 0 ? '/bundles' : `/products?brand=${encodeURIComponent(brandSlug)}`;
  const sectionContext = subcategoryName || categoryName || brandName;

  const renderCard = (product, focusable) => {
    const isBundle = Boolean(product.bundleSlug);
    const name = isBundle ? product.name : getProductName(product, locale);
    const badge = isBundle
      ? (product.comingSoon ? copy.bundles.comingSoon : product.badge ? `${copy.bundles.save} ${formatPrice(product.badge)}` : '')
      : getProductBadge(product, locale);
    const images = isBundle ? [] : collectProductImages(product);
    const image = images[0] || product.image || '';
    return (
      <Link
        className="brand-strip-card"
        to={isBundle ? `/bundles/${product.bundleSlug}` : `/products/${product.slug}`}
        key={`${brandSlug}-${product.id}`}
        tabIndex={focusable ? undefined : -1}
      >
        <span className="brand-strip-card__media">
          {badge && <span className={`brand-strip-card__badge${isFeaturedBadgeLabel(badge) ? ' is-featured' : ''}`}>{badge}</span>}
          {image
            ? <img className="brand-strip-card__image" src={image} alt={name} loading="lazy" decoding="async" />
            : <span className="brand-strip-card__image bundle-image--empty" aria-hidden="true">{(name || '').slice(0, 1)}</span>}
        </span>
        <span className="brand-strip-card__name">{name}</span>
        <span className="brand-strip-card__price">
          <strong>{formatPrice(product.price)}</strong>
          {product.originalPrice && <del>{formatPrice(product.originalPrice)}</del>}
        </span>
      </Link>
    );
  };

  const renderGroup = (index) => (
    <div
      className="brand-strip__group"
      key={`group-${index}`}
      aria-hidden={index === 0 ? undefined : 'true'}
    >
      {products.map((product) => renderCard(product, index === 0))}
    </div>
  );

  return (
    <section
      className={`brand-strip${concealed ? ' is-concealed' : ''}`}
      data-brand={brandSlug}
      data-category={categorySlug || undefined}
      data-subcategory={subcategorySlug || undefined}
      aria-label={sectionContext ? `${copy.home.featuredPicks} · ${sectionContext}` : copy.home.featuredPicks}
      style={deckIndex == null ? undefined : { '--deck-index': deckIndex }}
    >
      <div className="brand-strip__head">
        <h3 className="brand-strip__title">{copy.home.featuredPicks}</h3>
        <Link className="brand-strip__all" to={viewAllTo}>
          <span>{copy.home.viewAll}</span>
          <span aria-hidden="true">{arrow}</span>
        </Link>
      </div>
      <div
        className="brand-strip__viewport"
        onPointerDown={pauseForInteraction}
        onTouchStart={pauseForInteraction}
        onScroll={scopedBySubcategory ? undefined : normalizeStripScroll}
      >
        <div
          className={`brand-strip__track${paused ? ' is-paused' : ''}${scopedBySubcategory ? ' is-subcategory' : ''}`}
          style={{ '--strip-groups': stripGroups }}
        >
          {Array.from({ length: stripGroups }, (_, index) => renderGroup(index))}
        </div>
      </div>
    </section>
  );
}
