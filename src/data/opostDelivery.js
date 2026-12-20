/**
 * Velvet checkout client for platform automatic Opost delivery pricing.
 *
 * The platform API is the Source of Truth:
 * - GET /api/delivery/mode
 * - GET /api/delivery/opost/cities
 * - GET /api/delivery/opost/areas?cityId=
 * - POST /api/delivery/opost/quote
 *
 * This module never invents a delivery fee. Missing or failed quotes stay errors.
 * Quote items follow the current storefront order contract: bundle lines send
 * only bundleId + quantity; product lines keep productId, variantId, quantity.
 */

import { parseJsonResponse, storefrontFetch } from './apiClient.js';

export const CHECKOUT_PAYMENT_METHOD = 'Cash on delivery';

function asArray(payload) {
  return Array.isArray(payload) ? payload : [];
}

export function checkoutQuoteItems(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item) => (item.bundleId
      ? { bundleId: String(item.bundleId), quantity: Math.max(1, Number(item.quantity) || 1) }
      : {
        productId: String(item.productId ?? '').trim(),
        variantId: item.variantId ? String(item.variantId) : undefined,
        quantity: Math.max(1, Number(item.quantity) || 1),
      }))
    .filter((item) => item.bundleId || item.productId);
}

export function normalizeCheckoutMode(payload) {
  return payload?.checkoutMode === 'opost' ? 'opost' : 'manual';
}

export function normalizeOpostCity(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return { id, name: String(raw.name || id) };
}

export function normalizeOpostArea(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  const cityId = Number(raw.cityId ?? raw.city_id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return {
    id,
    cityId: Number.isSafeInteger(cityId) ? cityId : null,
    name: String(raw.name || id),
    deliveryPrice: null,
    pricingMode: 'opost_quote',
    currency: String(raw.currency || 'ILS').trim().toUpperCase() || 'ILS',
  };
}

export function normalizeOpostQuote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const customerDeliveryCharge = Number(raw.customerDeliveryCharge);
  const carrierFee = Number(raw.carrierFee);
  const merchandiseSubtotal = Number(raw.merchandiseSubtotal);
  const quoteDigest = String(raw.quoteDigest || '').trim();
  if (!quoteDigest || !Number.isFinite(customerDeliveryCharge) || customerDeliveryCharge < 0) return null;
  if (!Number.isFinite(carrierFee) || carrierFee < 0) return null;
  return {
    providerCityId: Number(raw.providerCityId),
    providerAreaId: Number(raw.providerAreaId),
    cityName: String(raw.cityName || ''),
    areaName: String(raw.areaName || ''),
    merchandiseSubtotal: Number.isFinite(merchandiseSubtotal) ? merchandiseSubtotal : 0,
    carrierFee,
    customerDeliveryCharge,
    freeDelivery: raw.freeDelivery === true,
    currency: String(raw.currency || 'ILS').trim().toUpperCase() || 'ILS',
    quoteDigest,
    quotedAt: raw.quotedAt || null,
    expiresAt: raw.expiresAt || null,
    pricingMode: 'opost_quote',
  };
}

async function readDelivery(path, options) {
  const response = await storefrontFetch(path, options);
  const payload = await parseJsonResponse(response);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      code: payload?.code || '',
      message: String(payload?.message || payload?.error || '').trim() || 'Delivery request failed.',
      details: payload?.details || null,
    };
  }
  return { ok: true, payload };
}

export async function fetchCheckoutDeliveryMode() {
  try {
    const result = await readDelivery('/api/delivery/mode');
    if (!result.ok) return { ...result, checkoutMode: 'manual' };
    return { ok: true, checkoutMode: normalizeCheckoutMode(result.payload), payload: result.payload };
  } catch (error) {
    return { ok: false, status: 0, checkoutMode: 'manual', message: error?.message || 'Unable to load delivery mode.' };
  }
}

export async function fetchOpostCities() {
  try {
    const result = await readDelivery('/api/delivery/opost/cities');
    if (!result.ok) return { ...result, cities: [] };
    return { ok: true, cities: asArray(result.payload).map(normalizeOpostCity).filter(Boolean) };
  } catch (error) {
    return { ok: false, status: 0, cities: [], message: error?.message || 'Unable to load delivery cities.' };
  }
}

export async function fetchOpostAreas(cityId, q = '') {
  try {
    const query = new URLSearchParams({ cityId: String(cityId) });
    if (q) query.set('q', q);
    const result = await readDelivery(`/api/delivery/opost/areas?${query}`);
    if (!result.ok) return { ...result, areas: [] };
    return { ok: true, areas: asArray(result.payload).map(normalizeOpostArea).filter(Boolean) };
  } catch (error) {
    return { ok: false, status: 0, areas: [], message: error?.message || 'Unable to load delivery areas.' };
  }
}

export async function quoteOpostCheckout({
  providerCityId,
  providerAreaId,
  items,
  couponCode,
  paymentMethod = CHECKOUT_PAYMENT_METHOD,
} = {}) {
  try {
    const result = await readDelivery('/api/delivery/opost/quote', {
      method: 'POST',
      body: {
        provider_city_id: Number(providerCityId),
        provider_area_id: Number(providerAreaId),
        items: checkoutQuoteItems(items),
        couponCode: couponCode ? String(couponCode) : undefined,
        paymentMethod,
      },
    });
    if (!result.ok) return { ...result, quote: null };
    const quote = normalizeOpostQuote(result.payload);
    if (!quote) {
      return {
        ok: false,
        status: 502,
        code: 'PROVIDER_QUOTE_FAILED',
        message: 'Opost did not return a delivery fee for this area.',
        quote: null,
      };
    }
    return { ok: true, quote };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      code: 'PROVIDER_QUOTE_FAILED',
      message: error?.message || 'Unable to quote delivery.',
      quote: null,
    };
  }
}

export function isOpostAreaRejected(result) {
  if (!result || result.ok) return false;
  return result.code === 'OPOST_AREA_UNAVAILABLE' || result.code === 'OPOST_AREA_REQUIRED' || result.code === 'OPOST_CITY_AREA_MISMATCH';
}

export function isOpostQuoteStale(result) {
  return Boolean(result && !result.ok && result.code === 'QUOTE_STALE');
}

export function isQuoteExpired(quote, now = Date.now()) {
  if (!quote?.expiresAt) return false;
  const expires = Date.parse(quote.expiresAt);
  return Number.isFinite(expires) && expires <= now;
}
