import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildOrderPayload } from '../src/data/orders.js';
import {
  checkoutQuoteItems,
  normalizeCheckoutMode,
  normalizeOpostArea,
  normalizeOpostQuote,
  isOpostQuoteStale,
  isQuoteExpired,
} from '../src/data/opostDelivery.js';
import { translations } from '../src/i18n/translations.js';

const checkoutPage = fs.readFileSync(new URL('../src/pages/CheckoutPage.jsx', import.meta.url), 'utf8');
const opostModule = fs.readFileSync(new URL('../src/data/opostDelivery.js', import.meta.url), 'utf8');
const ordersModule = fs.readFileSync(new URL('../src/data/orders.js', import.meta.url), 'utf8');

test('Opost client uses the platform automatic pricing endpoints', () => {
  assert.match(opostModule, /\/api\/delivery\/mode/);
  assert.match(opostModule, /\/api\/delivery\/opost\/cities/);
  assert.match(opostModule, /\/api\/delivery\/opost\/areas\?/);
  assert.match(opostModule, /\/api\/delivery\/opost\/quote/);
  assert.match(opostModule, /provider_city_id/);
  assert.match(opostModule, /provider_area_id/);
  assert.doesNotMatch(opostModule, /customer_delivery_price|manualPrice/);
});

test('checkout loads mode and never treats a failed quote as free delivery', () => {
  assert.match(checkoutPage, /fetchCheckoutDeliveryMode/);
  assert.match(checkoutPage, /quoteOpostCheckout/);
  assert.match(checkoutPage, /checkout-opost-city/);
  assert.match(checkoutPage, /checkout-opost-area/);
  assert.match(checkoutPage, /checkoutMode !== 'opost'/);
  assert.match(checkoutPage, /selectedOpostCity\?\.name, selectedOpostArea\?\.name/);
  assert.match(checkoutPage, /quoteDeliveryError/);
  assert.match(checkoutPage, /disabled=\{!canPlaceOrder\}/);
  assert.match(checkoutPage, /quoteReady/);
  assert.doesNotMatch(checkoutPage, /area\.deliveryPrice/);
  assert.doesNotMatch(checkoutPage, /checkout-coupon/);
});

test('current storefront checkout contracts remain wired', () => {
  assert.match(checkoutPage, /CountrySelect/);
  assert.match(checkoutPage, /isValidPhone/);
  assert.match(checkoutPage, /idempotencyRef/);
  assert.match(checkoutPage, /item\.href \|\| `\/products\/\$\{item\.slug\}`/);
  assert.match(checkoutPage, /fetchDeliveryZones/);
  assert.match(checkoutPage, /deliveryZone: checkoutMode === 'manual' \? selectedZone : null/);
  assert.match(checkoutPage, /Boolean\(selectedZone\)/);
});

test('Opost order payload sends area ids and digest without a client fee', () => {
  const payload = buildOrderPayload({
    customer: { name: 'Sara', phone: '0598123456', city: 'Ramallah', address: 'Street 1' },
    items: [{ productId: 'p1', variantId: 'v1', quantity: 1 }],
    opostDelivery: { provider_city_id: 5, provider_area_id: 34, quoteDigest: 'abc123' },
  });
  assert.equal(payload.provider_city_id, 5);
  assert.equal(payload.provider_area_id, 34);
  assert.equal(payload.quoteDigest, 'abc123');
  assert.equal(payload.deliveryZoneId, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'delivery_price'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'couponCode'), false);
  assert.match(ordersModule, /Idempotency-Key/);
});

test('quote and order items keep current bundle and variant payloads', () => {
  const items = checkoutQuoteItems([
    { productId: 'p1', variantId: 'v9', quantity: 2 },
    { bundleId: 'b1', quantity: 1, productId: '' },
  ]);
  assert.deepEqual(items[0], { productId: 'p1', variantId: 'v9', quantity: 2 });
  assert.deepEqual(items[1], { bundleId: 'b1', quantity: 1 });
  const payload = buildOrderPayload({
    items: [{ bundleId: 'b1', quantity: 1 }],
    opostDelivery: { providerCityId: 5, providerAreaId: 34, quoteDigest: 'd1' },
  });
  assert.deepEqual(payload.items, [{ bundleId: 'b1', quantity: 1 }]);
});

test('quote normalization rejects missing fees and keeps server charges', () => {
  assert.equal(normalizeCheckoutMode({ checkoutMode: 'opost' }), 'opost');
  assert.equal(normalizeOpostArea({ id: 34, cityId: 5, name: 'Al-Masyoun', deliveryPrice: null }).deliveryPrice, null);
  assert.equal(normalizeOpostQuote({ customerDeliveryCharge: 25, quoteDigest: '' }), null);
  const quote = normalizeOpostQuote({
    providerCityId: 5,
    providerAreaId: 34,
    merchandiseSubtotal: 300,
    carrierFee: 25,
    customerDeliveryCharge: 25,
    freeDelivery: false,
    quoteDigest: 'digest',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });
  assert.equal(quote.customerDeliveryCharge, 25);
  assert.equal(quote.carrierFee, 25);
  assert.equal(isQuoteExpired({ expiresAt: new Date(Date.now() - 1000).toISOString() }), true);
  assert.equal(isOpostQuoteStale({ ok: false, code: 'QUOTE_STALE' }), true);
});

test('Arabic and English Opost checkout copy exists without a coupon field', () => {
  for (const key of [
    'deliveryCity',
    'selectDeliveryCity',
    'searchDeliveryArea',
    'quotingDelivery',
    'quoteDeliveryError',
    'quoteStale',
    'selectDeliveryCityRequired',
  ]) {
    assert.ok(String(translations.en.checkout[key] || '').trim(), `missing EN ${key}`);
    assert.ok(String(translations.ar.checkout[key] || '').trim(), `missing AR ${key}`);
  }
  assert.equal(translations.en.checkout.couponCode, undefined);
  assert.equal(translations.ar.checkout.couponCode, undefined);
});
