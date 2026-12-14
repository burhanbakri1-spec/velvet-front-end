import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { trackPlatformEvent } from '../analytics/platformAnalytics';
import { canonicalProductNames } from '../data/products';

import { resolveSelectionPrice, selectedVariant } from '../data/inventory';

const STORAGE_KEY = 'play-store-cart-v1';
const CartContext = createContext(null);

function readStoredCart() {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function makeItemKey(productId, selections) {
  const optionKey = Object.entries(selections || {}).sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => `${name}:${value}`).join('|');
  return `${productId}|${optionKey}`;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readStoredCart);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addItem = (product, selections = {}, quantity = 1, selectedImage, variant = selectedVariant(product, selections)) => {
    const { price } = resolveSelectionPrice(product, selections, variant);
    const key = makeItemKey(product.id, selections);
    const maxStock = product.inventoryManaged ? Math.max(0, Number(variant?.stock ?? product.stock ?? 0)) : null;
    if (maxStock === 0) return;
    setItems((current) => {
      const existing = current.find((item) => item.key === key);
      if (existing) return current.map((item) => item.key === key ? { ...item, price, variantId: variant?.id || item.variantId || '', maxStock, quantity: maxStock == null ? item.quantity + quantity : Math.min(maxStock, item.quantity + quantity) } : item);
      const names = canonicalProductNames(product);
      return [...current, {
        key,
        productId: product.id,
        slug: product.slug,
        name: names.en,
        nameAr: names.ar,
        image: selectedImage || product.image,
        price,
        selections,
        quantity: maxStock == null ? quantity : Math.min(maxStock, quantity),
        variantId: variant?.id || '',
        maxStock,
      }];
    });
    // Tracked outside the updater: React may re-invoke state updaters
    // (StrictMode) and a side effect inside would double-count the add.
    trackPlatformEvent('add_to_cart', { productId: product.id });
  };

  // Bundle lines are priced and validated by the server; the cart only keeps a
  // display snapshot. maxStock mirrors the server-calculated available units.
  const addBundle = (bundle, quantity = 1) => {
    const maxStock = bundle.availableUnits == null ? null : Math.max(0, Number(bundle.availableUnits));
    if (maxStock === 0 || bundle.purchasable === false || bundle.comingSoon) return;
    const key = `bundle:${bundle.id}`;
    setItems((current) => {
      const existing = current.find((item) => item.key === key);
      const cap = (value) => (maxStock == null ? value : Math.min(maxStock, value));
      if (existing) return current.map((item) => item.key === key ? { ...item, price: bundle.price, maxStock, quantity: cap(item.quantity + quantity) } : item);
      return [...current, {
        key,
        kind: 'bundle',
        bundleId: bundle.id,
        productId: '',
        slug: bundle.slug,
        href: `/bundles/${bundle.slug}`,
        name: bundle.nameEn || bundle.name,
        nameAr: bundle.nameAr || '',
        image: bundle.image,
        price: bundle.price,
        selections: {},
        quantity: cap(quantity),
        variantId: '',
        maxStock,
      }];
    });
  };

  const removeItem = (key) => {
    const removed = items.find((item) => item.key === key);
    setItems((current) => current.filter((item) => item.key !== key));
    if (removed?.productId) {
      // Same rule as addItem: the effect lives outside setItems, never in it.
      trackPlatformEvent('remove_from_cart', { productId: removed.productId });
    }
  };

  const updateQuantity = (key, quantity) => {
    if (quantity < 1) {
      // Quantity 0/− is the removal path (cart "−" button): count it once.
      const removed = items.find((item) => item.key === key);
      setItems((current) => current.filter((item) => item.key !== key));
      if (removed?.productId) trackPlatformEvent('remove_from_cart', { productId: removed.productId });
      return;
    }
    setItems((current) => current.map((item) => item.key === key ? { ...item, quantity: item.maxStock == null ? quantity : Math.min(item.maxStock, quantity) } : item));
  };
  const clearCart = () => setItems([]);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const value = useMemo(() => ({ items, addItem, addBundle, updateQuantity, removeItem, clearCart, itemCount, subtotal }), [items, itemCount, subtotal]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider');
  return value;
}
