import { useState } from 'react';
import { BundleAvailability, BundleImage } from '../components/BundleCard';
import PageNavigation from '../components/PageNavigation';
import { useCart } from '../context/CartContext';
import { formatPrice } from '../data/currency';
import { useBundle } from '../hooks/useBundles';
import { useI18n } from '../i18n/I18nContext';
import { Link } from '../routing/Router';

export default function BundleDetailsPage({ slug }) {
  const { copy } = useI18n();
  const { addBundle, items } = useCart();
  const { status, bundle } = useBundle(slug);
  const [added, setAdded] = useState(false);

  if (status === 'loading') return <section className="bundles-page"><p className="bundles-page__note" role="status">{copy.bundles.loading}</p></section>;
  if (!bundle) {
    return (
      <section className="category-empty">
        <h1>{status === 'error' ? copy.bundles.error : copy.bundles.missing}</h1>
        <Link to="/bundles">{copy.bundles.back}</Link>
      </section>
    );
  }

  const inCart = items.find((item) => item.key === `bundle:${bundle.id}`)?.quantity || 0;
  const atLimit = bundle.availableUnits != null && inCart >= bundle.availableUnits;
  const canAdd = bundle.purchasable && bundle.available && !atLimit;
  const galleryImages = Array.isArray(bundle.galleryImages) ? bundle.galleryImages : [];

  const handleAdd = () => {
    if (!canAdd) return;
    addBundle(bundle, 1);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2400);
  };

  return (
    <div className="bundle-detail">
      <PageNavigation
        fallbackPath="/bundles"
        breadcrumbs={[{ label: copy.meta.home, to: '/' }, { label: copy.bundles.title, to: '/bundles' }, { label: bundle.name }]}
      />
      <div className="bundle-detail__layout">
        <div className="bundle-detail__media">
          <BundleImage bundle={bundle} className="bundle-detail__image" />
          {galleryImages.length > 1 && (
            <section className="bundle-detail__gallery" aria-labelledby="bundle-gallery-heading">
              <h2 id="bundle-gallery-heading" className="bundle-detail__gallery-title">{copy.bundles.galleryTitle}</h2>
              <div className="bundle-detail__gallery-grid">
                {galleryImages.map((url, index) => (
                  <img key={`${url}-${index}`} src={url} alt={bundle.name} loading="lazy" />
                ))}
              </div>
            </section>
          )}
        </div>
        <div className="bundle-detail__summary">
          <span className="store-eyebrow">{copy.bundles.eyebrow}</span>
          <h1 data-testid="bundle-title">{bundle.name}</h1>
          {bundle.description && <p className="bundle-detail__description">{bundle.description}</p>}
          <div className="bundle-detail__price" data-testid="bundle-price">
            <strong>{formatPrice(bundle.price)}</strong>
            {bundle.original > 0 && <s>{formatPrice(bundle.original)}</s>}
            {bundle.savings > 0 && <span className="bundle-detail__save">{copy.bundles.save} {formatPrice(bundle.savings)}</span>}
          </div>
          <BundleAvailability bundle={bundle} />
          <button className="store-primary-button bundle-detail__add" type="button" disabled={!canAdd} onClick={handleAdd} data-testid="bundle-add">
            {bundle.comingSoon ? copy.bundles.comingSoon : !bundle.available ? copy.bundles.soldOut : added ? copy.bundles.addedToCart : copy.bundles.add}
          </button>
        </div>
      </div>

      <section className="bundle-components" aria-labelledby="bundle-components-heading">
        <h2 id="bundle-components-heading">{copy.bundles.included}</h2>
        {bundle.items.length === 0 && <p className="bundle-components__soon" data-testid="bundle-contents-soon">{copy.bundles.contentsSoon}</p>}
        <ul>
          {bundle.items.map((component) => (
            <li key={component.id} className={component.available ? '' : 'is-out'}>
              {component.image
                ? <img src={component.image} alt={component.name} loading="lazy" />
                : <span className="bundle-components__noimg" aria-hidden="true" />}
              <div>
                {component.href ? <Link to={component.href}>{component.name}</Link> : <span>{component.name}</span>}
                <small>{copy.bundles.quantityShort}: {component.quantity}{component.available ? '' : ` · ${copy.bundles.componentSoldOut}`}</small>
              </div>
              <span className="bundle-components__price">{formatPrice(component.unitPrice * component.quantity)}</span>
            </li>
          ))}
        </ul>
        {bundle.original > 0 && (
          <p className="bundle-components__total">{copy.bundles.separately}: <s>{formatPrice(bundle.original)}</s> · {copy.bundles.bundlePrice}: <strong>{formatPrice(bundle.price)}</strong></p>
        )}
      </section>
    </div>
  );
}
