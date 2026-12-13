import { useBundleList } from '../hooks/useBundles';
import { useI18n } from '../i18n/I18nContext';
import { Link } from '../routing/Router';
import BundleCard from './BundleCard';

/** Grid of published bundles. Renders nothing when there are none (home/brand shelves). */
export function BundleGrid({ bundles }) {
  return (
    <div className="bundle-grid">
      {bundles.map((bundle) => <BundleCard key={bundle.id} bundle={bundle} />)}
    </div>
  );
}

export default function BundleShelf({ limit = 4, showLink = true, headingId = 'bundle-shelf-heading' }) {
  const { copy } = useI18n();
  const { status, bundles } = useBundleList();
  if (status !== 'ready' || bundles.length === 0) return null;
  return (
    <section className="bundle-shelf" aria-labelledby={headingId} data-testid="bundle-shelf">
      <div className="bundle-shelf__head">
        <div>
          <span className="store-eyebrow">{copy.bundles.eyebrow}</span>
          <h2 id={headingId}>{copy.bundles.homeTitle}</h2>
          <p>{copy.bundles.homeBody}</p>
        </div>
        {showLink && <Link className="store-secondary-button" to="/bundles">{copy.bundles.viewAll}</Link>}
      </div>
      <BundleGrid bundles={bundles.slice(0, limit)} />
    </section>
  );
}
