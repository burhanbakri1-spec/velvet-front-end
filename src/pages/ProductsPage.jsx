import { useEffect, useMemo, useState } from 'react';
import ProductCard from '../components/ProductCard';
import ShopFilterBar from '../components/ShopFilterBar';
import BrandSelector from '../components/BrandSelector';
import PageNavigation from '../components/PageNavigation';
import { filterProducts, getBrand, resolvePath, sortProducts } from '../data/velvetCatalog';
import { BundleGrid } from '../components/BundleShelf';
import { useBundleList } from '../hooks/useBundles';
import { bundleMatchesSearch } from '../data/bundles';
import { getShopPriority, isExplicitCustomerSort, orderShopCatalog } from '../data/displayPriority';
import { useI18n } from '../i18n/I18nContext';
import { useShopGridDensity } from '../hooks/useShopGridDensity';
import { useShopState } from '../hooks/useShopState';

const MAX_VISIBLE = 48;

export default function ProductsPage() {
  const { copy, locale } = useI18n();
  const { state, toggle, select, removeFilter, clearFilters, resetAll, setSearch, setSort, clearGroup } = useShopState();
  const { gridCols, setGridCols } = useShopGridDensity();
  const [limit, setLimit] = useState(MAX_VISIBLE);

  useEffect(() => setLimit(MAX_VISIBLE), [state]);

  const results = useMemo(() => {
    const filtered = filterProducts(state);
    if (isExplicitCustomerSort(state.sort)) return sortProducts(filtered, state.sort, locale);
    const priority = getShopPriority(state.brand);
    if (!priority?.orderedIds?.length) return sortProducts(filtered, state.sort, locale);
    return orderShopCatalog(filtered, priority.orderedIds);
  }, [state, locale]);
  const path = useMemo(() => resolvePath(state), [state]);
  // Eligible published bundles assigned to the selected brand are part of its shop results.
  const brandHasBundles = Boolean(state.brand) && Number(getBrand(state.brand)?.bundleCount) > 0 && !state.category;
  // A search with no brand also looks through all eligible bundles (no duplicates: bundle products are not rendered as plain products).
  const searchTerm = String(state.search || '').trim();
  const searchAcrossBundles = Boolean(searchTerm) && !state.brand && !state.category;
  const { bundles: loadedBundles } = useBundleList({ brandSlug: state.brand, enabled: brandHasBundles || searchAcrossBundles });
  const shownBundles = useMemo(
    () => ((brandHasBundles || searchAcrossBundles) ? loadedBundles.filter((bundle) => bundleMatchesSearch(bundle, searchTerm)) : []),
    [brandHasBundles, searchAcrossBundles, loadedBundles, searchTerm],
  );
  const shown = results.slice(0, limit);
  const showAllNote = results.length > shown.length;

  const breadcrumbs = [{ label: copy.meta.home, to: '/' }];
  if (path.brand) breadcrumbs.push({ label: path.brand.name[locale], to: `/brands/${state.brand}` });
  if (path.category) {
    breadcrumbs.push({
      label: path.category.name[locale],
      to: path.brand ? `/brands/${state.brand}/category/${state.category}` : undefined,
    });
  }
  if (path.sub) breadcrumbs.push({ label: path.sub.name[locale] });

  const fallback = state.brand ? `/brands/${state.brand}` : '/';

  return (
    <div className="shop-page">
      <PageNavigation fallbackPath={fallback} breadcrumbs={breadcrumbs} />
      <BrandSelector activeSlug={state.brand} />

      <ShopFilterBar
        state={state}
        resultCount={results.length + shownBundles.length}
        onToggle={toggle}
        onSelect={select}
        onRemove={removeFilter}
        onClearGroup={clearGroup}
        onClearAll={clearFilters}
        onSortChange={setSort}
        onSearchChange={setSearch}
        gridCols={gridCols}
        onGridColsChange={setGridCols}
      />

      <main className="shop-content">
        {shownBundles.length > 0 && (
          <section className="brand-bundles" id="shop-bundles" aria-label={copy.bundles.title} data-testid="shop-bundles">
            <BundleGrid bundles={shownBundles} />
          </section>
        )}
        {results.length > 0 ? (
          <>
            <div className={`shop-products shop-products--pref-${gridCols}`} data-shop-grid-cols={gridCols}>
              {shown.map((product) => <ProductCard product={product} key={product.id} />)}
            </div>
            {showAllNote && (
              <div className="shop-more">
                <button type="button" onClick={() => setLimit(results.length)}>
                  {copy.shop.showAll} {copy.shop.of} {results.length}
                </button>
              </div>
            )}
          </>
        ) : shownBundles.length > 0 ? null : (
          <div className="shop-empty">
            <h3>{copy.shop.emptyTitle}</h3>
            <p>{copy.shop.emptyBody}</p>
            <div className="shop-empty__actions">
              <button type="button" onClick={clearFilters}>{copy.shop.resetFilters}</button>
              <button type="button" onClick={resetAll}>{copy.shop.resetAll}</button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
