import { useEffect, useState } from 'react';
import { fetchBundle, fetchBundles, toBundleView } from '../data/bundles';
import { useI18n } from '../i18n/I18nContext';

/** status: 'loading' | 'ready' | 'error' */
export function useBundleList({ brandSlug = '', enabled = true } = {}) {
  const { locale } = useI18n();
  const [state, setState] = useState({ status: 'loading', raw: [] });

  useEffect(() => {
    let cancelled = false;
    if (!enabled) { setState({ status: 'ready', raw: [] }); return undefined; }
    setState((current) => ({ ...current, status: 'loading' }));
    fetchBundles(brandSlug)
      .then((raw) => { if (!cancelled) setState({ status: 'ready', raw }); })
      .catch(() => { if (!cancelled) setState({ status: 'error', raw: [] }); });
    return () => { cancelled = true; };
  }, [brandSlug, enabled]);

  return { status: state.status, bundles: state.raw.map((entry) => toBundleView(entry, locale)) };
}

export function useBundle(slug) {
  const { locale } = useI18n();
  const [state, setState] = useState({ status: 'loading', raw: null });

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading', raw: null });
    fetchBundle(slug)
      .then((raw) => { if (!cancelled) setState({ status: raw ? 'ready' : 'missing', raw }); })
      .catch(() => { if (!cancelled) setState({ status: 'error', raw: null }); });
    return () => { cancelled = true; };
  }, [slug]);

  return { status: state.status, bundle: state.raw ? toBundleView(state.raw, locale) : null };
}
