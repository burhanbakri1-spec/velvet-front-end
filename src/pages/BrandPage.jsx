import { useRef } from 'react';
import { artwork } from '../data/products';
import { getBrand, getBrandAbout, getBrandPageHeaderMedia } from '../data/velvetCatalog';
import { getStorefrontCategories } from '../data/storefrontVisibility';
import BrandShowcase from '../components/BrandShowcase';
import BrandProductStrip from '../components/BrandProductStrip';
import { useHeroStageMotion } from '../components/useHeroStageMotion';
import { PlayButton } from '../components/Hero';
import { useStorefrontVideo } from '../components/useStorefrontVideo';
import PageNavigation from '../components/PageNavigation';import { useI18n } from '../i18n/I18nContext';
import { Link } from '../routing/Router';
import { useBundleList } from '../hooks/useBundles';
import { BundleGrid } from '../components/BundleShelf';

// VELVET sub-brand page: renders like the parent VELVET homepage, but the
// full-width showcase banners represent this brand's categories instead of
// VELVET sub-brands. Brand hero on top, then one BrandShowcase per category
// linking to the shared shop filtered to /{locale}/products?brand=…&category=….
export default function BrandPage({ slug }) {
  const brand = getBrand(slug);
  const media = getBrandPageHeaderMedia(slug);
  const cursorRef = useRef(null);
  const videoRef = useRef(null);
  const { copy, locale } = useI18n();
  useHeroStageMotion('showcases', true);
  const { playing, togglePlayback } = useStorefrontVideo(videoRef, { sourceKey: media.video || '' });
  // A brand that lists bundles shows its published bundles instead of ordinary products.
  const hasBundles = Number(brand?.bundleCount) > 0;
  const { bundles } = useBundleList({ brandSlug: slug, enabled: hasBundles });

  const moveCursor = (event) => {
    if (event.pointerType !== 'mouse' || window.innerWidth <= 760 || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const cursor = cursorRef.current;
    cursor.style.left = `${event.clientX}px`;
    cursor.style.top = `${event.clientY}px`;
    cursor.classList.add('is-visible');
  };

  const hideCursor = () => cursorRef.current?.classList.remove('is-visible');

  if (!brand) {
    return (
      <section className="category-empty">
        <span className="store-eyebrow">VELVET</span>
        <h1>{copy.category.missing}</h1>
        <Link to="/products">{copy.category.allProducts}</Link>
      </section>
    );
  }

  const brandAbout = getBrandAbout(slug, locale);
  // Shared temporary visibility override — hidden banners are dropped before the
  // sequence renders, so slide order/index stay contiguous with no blank slots.
  const categoryBanners = getStorefrontCategories(brand);

  return (
    <div className="category-page">
      <PageNavigation
        fallbackPath="/"
        breadcrumbs={[
          { label: copy.meta.home, to: '/' },
          { label: brand.name[locale] },
        ]}
      />
      <section
        className={`category-hero brand-hero ${playing ? 'is-playing' : 'is-paused'}`}
        style={{ '--c1': brand.accent, '--c2': brand.palette[1], '--c3': brand.palette[2] }}
        onPointerEnter={moveCursor}
        onPointerMove={moveCursor}
        onPointerLeave={hideCursor}
      >
        {media.video ? (
          <video ref={videoRef} className="category-hero__media" src={media.video} poster={media.poster || brand.image} playsInline onClick={togglePlayback} />
        ) : (
          <img className="category-hero__media" src={media.poster || brand.image} alt="" />
        )}
        <div className="category-hero__shade" aria-hidden="true" />
        <a className="category-hero__link" href="#category-products" aria-label={`${copy.home.view} ${brand.name[locale]}`} />
        <div className="category-hero__title">
          <h1>{brand.name[locale]}</h1>
        </div>
        <p className="category-hero__description">{brand.tagline[locale]}</p>
        {media.video && <PlayButton label={playing ? copy.home.pause : copy.home.play} playing={playing} onClick={togglePlayback} />}
        <span className="showcase-view-cursor" ref={cursorRef} aria-hidden="true">{copy.home.view}</span>
      </section>

      {brandAbout?.description ? (
        <section className="brand-about" aria-labelledby="brand-about-heading">
          <div className="brand-about__intro">
            {brandAbout.eyebrow ? <span className="store-eyebrow">{brandAbout.eyebrow}</span> : null}
            <h2 id="brand-about-heading">{brandAbout.title}</h2>
          </div>
          <p className="brand-about__description">{brandAbout.description}</p>
        </section>
      ) : null}

      {bundles.length > 0 ? (
        <section className="brand-bundles" id="brand-bundles" aria-label={copy.bundles.title} data-testid="brand-bundles">
          <BundleGrid bundles={bundles} />
        </section>
      ) : null}

      <section className="category-showcases" id="category-products" aria-label={`${brand.name[locale]} ${copy.shop.category}`}>
        <div id="showcases" data-brand-category-deck>
          <div className="hero-stage-shell">
            <div className="hero-stage">
              {categoryBanners.map((category, index) => (
                <section className="home-brand" key={category.slug}>
                  <div className="home-brand__banner-layer">
                    <BrandShowcase
                      variant="full-banner"
                      notebookTab
                      mediaLoading="eager"
                      mediaFetchPriority={index === 0 ? 'high' : undefined}
                      to={`/products?brand=${encodeURIComponent(slug)}&category=${encodeURIComponent(category.slug)}`}
                      brand={{
                        ...brand,
                        slug: category.slug,
                        name: category.name,
                        image: category.heroImage || artwork(category.name.en, brand.home.palette, (index % 6) + 1),
                        palette: brand.home.palette,
                        scene: brand.home.scene,
                        home: {
                          logo: brand.home.logo,
                          kickerEn: category.description?.en || brand.home.kickerEn,
                          kickerAr: category.description?.ar || brand.home.kickerAr,
                        },
                      }}
                    />
                    <div className="home-brand__runway" aria-hidden="true" />
                  </div>
                  <div className="home-brand__product-layer">
                    <BrandProductStrip brandSlug={slug} deckIndex={index} categorySlug={category.slug} />
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
