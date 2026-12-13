import { BundleGrid } from '../components/BundleShelf';
import PageNavigation from '../components/PageNavigation';
import { useBundleList } from '../hooks/useBundles';
import { useI18n } from '../i18n/I18nContext';

export default function BundlesPage() {
  const { copy } = useI18n();
  const { status, bundles } = useBundleList();
  return (
    <div className="bundles-page">
      <PageNavigation fallbackPath="/" breadcrumbs={[{ label: copy.meta.home, to: '/' }, { label: copy.bundles.title }]} />
      <header className="bundles-page__head">
        <span className="store-eyebrow">{copy.bundles.eyebrow}</span>
        <h1>{copy.bundles.title}</h1>
        <p>{copy.bundles.intro}</p>
      </header>
      {status === 'loading' && <p className="bundles-page__note" role="status">{copy.bundles.loading}</p>}
      {status === 'error' && <p className="bundles-page__note" role="alert">{copy.bundles.error}</p>}
      {status === 'ready' && bundles.length === 0 && <p className="bundles-page__note">{copy.bundles.empty}</p>}
      {bundles.length > 0 && <BundleGrid bundles={bundles} />}
    </div>
  );
}
