import { useState } from 'react';
import { formatPrice } from '../data/currency';
import { useI18n } from '../i18n/I18nContext';
import { Link } from '../routing/Router';

export function BundleImage({ bundle, className = '' }) {
  const [broken, setBroken] = useState(false);
  if (!bundle.image || broken) {
    return <div className={`bundle-image bundle-image--empty ${className}`} aria-hidden="true"><span>{(bundle.name || '').slice(0, 1)}</span></div>;
  }
  return <div className={`bundle-image ${className}`}><img src={bundle.image} alt={bundle.name} loading="lazy" onError={() => setBroken(true)} /></div>;
}

export function BundleAvailability({ bundle }) {
  const { copy } = useI18n();
  if (bundle.comingSoon) return <span className="bundle-stock bundle-stock--soon" data-testid="bundle-coming-soon">{copy.bundles.comingSoon}</span>;
  if (!bundle.available) return <span className="bundle-stock bundle-stock--out">{copy.bundles.soldOut}</span>;
  if (bundle.availableUnits != null && bundle.availableUnits <= 3) {
    return <span className="bundle-stock bundle-stock--low">{copy.bundles.onlyLeft.replace('{n}', bundle.availableUnits)}</span>;
  }
  return null;
}

export default function BundleCard({ bundle }) {
  const { copy } = useI18n();
  return (
    <article className={`bundle-card ${bundle.available ? '' : bundle.comingSoon ? 'is-coming-soon' : 'is-sold-out'}`} data-testid="bundle-card" data-bundle-slug={bundle.slug} data-sale-state={bundle.saleState}>
      <Link className="bundle-card__media" to={`/bundles/${bundle.slug}`} aria-label={`${copy.bundles.view} ${bundle.name}`}>
        <BundleImage bundle={bundle} />
        {bundle.savings > 0 && <span className="bundle-card__save">{copy.bundles.save} {formatPrice(bundle.savings)}</span>}
      </Link>
      <div className="bundle-card__body">
        <h3><Link to={`/bundles/${bundle.slug}`}>{bundle.name}</Link></h3>
        {bundle.items.length > 0 && <p className="bundle-card__count">{bundle.items.length} {copy.bundles.items}</p>}
        <div className="bundle-card__price">
          <strong>{formatPrice(bundle.price)}</strong>
          {bundle.original > 0 && <s>{formatPrice(bundle.original)}</s>}
        </div>
        <BundleAvailability bundle={bundle} />
      </div>
    </article>
  );
}
