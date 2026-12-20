# 013 — Velvet storefront automatic Opost delivery pricing

Status: READY FOR REVIEW  
Storefront branch: `feat/t60-opost-recovery`  
Storefront worktree: `velvet-front-end/.worktrees/t60-opost-recovery`  
Storefront base: `origin/main` @ `abf1e23a227334aab1b802094214714c55427ab3`  
Platform branch: `feat/t60-opost-auto-pricing` @ uncommitted `d3613c1`  
Scope: Velvet checkout recovery onto current storefront `origin/main`. No Production, no live Opost, no Staging mode switch, no commit/push/deploy.

## Outcome

Velvet checkout on current `origin/main` consumes the platform automatic Opost pricing contract. Manual delivery zones remain unchanged. Opost mode never uses a stored customer area price. Existing bundle catalog, product variants, ISO country selector, `libphonenumber-js` validation, signature-based `Idempotency-Key` rotation, Arabic/English copy, and checkout layout stay on the current `origin/main` baseline.

## Recovery

The previous Velvet T60 worktree was based on stale local `main` `bcfd12a`, 48 commits behind fetched `origin/main` `abf1e23`. That worktree remains preserved and uncommitted:

- Stale worktree: `velvet-front-end/.worktrees/t60-opost-auto-pricing`
- Stale branch: `feat/t60-opost-auto-pricing`
- Stale base: `bcfd12aef4c20277c646e677fdb02a97bfb5816f`

Do not commit or release the stale Velvet implementation. Current `origin/main` is the authoritative baseline. Recovery ports only the necessary automatic Opost pricing onto that baseline.

## Contract

- `GET /api/delivery/mode` → `{ checkoutMode: "manual" | "opost", integrationEnabled, environment, provider }`
- `GET /api/delivery/opost/cities` → `[{ id, name }]`
- `GET /api/delivery/opost/areas?cityId=` → `[{ id, cityId, name, deliveryPrice: null, pricingMode: "opost_quote", currency }]`
- `POST /api/delivery/opost/quote` body: `{ provider_city_id, provider_area_id, items, couponCode?, paymentMethod }`
- Quote response: `{ providerCityId, providerAreaId, cityName, areaName, merchandiseSubtotal, carrierFee, customerDeliveryCharge, freeDelivery, currency, quoteDigest, quotedAt, expiresAt, pricingMode }`
- `POST /api/orders` Opost body adds `provider_city_id`, `provider_area_id`, `quoteDigest`. Manual body keeps `deliveryZoneId` / `delivery_city_key`. Client delivery fees are never sent.

The platform remains the pricing Source of Truth. The storefront displays quote/order values and does not recompute Opost fees. Quote items follow the current order contract: bundle lines send `{ bundleId, quantity }`; product lines keep `productId`, optional `variantId`, and `quantity`.

Customer delivery charge, carrier fee, COD, and settlement stay separate. Existing free-delivery rule is unchanged: merchandise after coupon `>= 500` sets the customer charge to 0 while the carrier fee remains the Opost quote.

No new customer-facing coupon input is added. Coupon pricing is verified through the existing platform `couponCode` contract.

## Acceptance

- VAC1 Manual checkout still loads zones, shows zone fees, and posts `deliveryZoneId`. Verified: 300 + 18 = 318.
- VAC2 Opost mode lists enabled cities and areas with no manual customer prices. Disabled area 35 is hidden.
- VAC3 Quote 25 ILS shows customer delivery 25 and total 325 for 300 merchandise.
- VAC4 Free delivery shows customer charge 0. Carrier fee stays 25 on the quote payload. Order total 500.
- VAC5 Cart and destination inputs requote. Failed/missing quotes block submit and never show free delivery. Coupon SAVE50 on 500 merchandise is verified through the existing API contract: 450 + 25 = 475.
- VAC6 Disabled/unavailable areas and stale quotes cannot create an order.
- VAC7 Successful Opost order persists server `delivery_price` and `total`. Idempotent replay does not create a second charge. Existing signature-based `Idempotency-Key` rotation remains.
- VAC8 Products, variants, and current bundle line fields remain in the quote/order payload. Bundle catalog `/bundles`, bundle details `/bundles/:slug`, `CartContext.addBundle`, bundle-aware cart links, and UI add-bundle checkout stay on current `origin/main`.
- VAC9 Searchable ISO country selector, `libphonenumber-js` phone validation, Arabic, English, RTL, desktop, and mobile checkout remain usable.
- VAC10 Tenant `X-Company-Id` / `X-Site-Id` headers stay on every delivery and order request.

## Preserve

BundlesPage, BundleDetailsPage, BundleCard, BundleShelf, bundle routes, `addBundle`, bundle order payloads, product variants, CountrySelect, `isValidPhone`, current checkout layout/styling, existing Arabic/English translations, Manual delivery behavior, and the existing free-delivery rule.

## Out of scope

Live Staging Opost enablement, Zoho, declared-goods rewrite, provider confirmation gates, Production, commit/push/deploy, new storefront coupon UI, platform reimplementation.

## Superseded evidence

Evidence under `velvet-front-end/.worktrees/t60-opost-auto-pricing/specs/013-t60-opost-auto-pricing/` is superseded. That stale spec incorrectly recorded: “Velvet `main` has no bundle catalog page.” Current `origin/main` has bundle catalog and details routes. Current verification lives in this recovery worktree.
