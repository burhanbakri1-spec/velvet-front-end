# Verification evidence — Velvet automatic Opost checkout recovery

Current isolated local run. Actual recovered Velvet preview from `.worktrees/t60-opost-recovery`. Updated platform API from `.worktrees/t60-opost-auto-pricing`. Mocked Opost. Disposable PostgreSQL `t60_pricing_staging` on `127.0.0.1:55435`. No live Opost, Staging mutation, or Production.

## Current commands

```text
npm test
```

Velvet: 638 tests, 635 passed, 3 failed. Failures are pre-existing on `origin/main` `abf1e23`:

- `test/brand-menu-media.test.js`: menuImage/headerImage independence; empty menuImage fallback
- `test/dynamic-catalog.test.js`: static VELVET catalog fallback when no brand entities are supplied

Targeted recovery tests: 99 passed (`opost-auto-pricing-checkout`, `delivery-zones-checkout`, `checkout-order-total-cart-clear`, `phone-normalize`, `bundle-catalog-integration`, `bundle-images`).

```text
npm run build
```

Production build succeeded. Vite emitted `dist/` (gitignored).

```text
node specs/013-t60-opost-auto-pricing/evidence/playwright-velvet-opost-recovery.mjs
```

Playwright: 80 assertions, 10 screenshots, `playwright-results.json` ok=true.

## Current coverage

- Bundle catalog `/bundles` and bundle details `/bundles/bundle-duo`
- UI add of an actual bundle, cart bundle href, and checkout persistence of `bundleId`
- Ordinary products and variant `tee-300-l`
- Searchable ISO country selector and invalid-phone blocking
- Existing `Idempotency-Key` send and replay without a duplicate order
- Manual checkout regression: 300 + 18 = 318, payload keeps `deliveryZoneId`
- Opost city/area selection and automatic 25 ILS fee
- 300 merchandise + 25 delivery = 325
- Free delivery customer charge 0 with carrier fee 25 preserved on the quote
- Cart quantity requote to free delivery at 600
- Coupon SAVE50 verified through the existing API contract: quote 450 + 25, order total 475. No storefront coupon field.
- Disabled areas hidden; provider failure blocks submit and is not free delivery
- Stale quote blocks order create
- Isolated order persistence with server financial values
- Arabic RTL desktop/mobile and English mobile
- Tenant headers on delivery and order requests

## Notes

Current `origin/main` includes the bundle catalog. Checkout payment remains Cash on delivery, matching the approved COD model. Failure screenshots were not written by the recovery harness.

## Superseded evidence

The following is not current verification:

- Stale Velvet worktree `velvet-front-end/.worktrees/t60-opost-auto-pricing` based on `bcfd12a`
- Stale Playwright harness `playwright-velvet-opost-auto-pricing.mjs` with 68 assertions / 9 screenshots
- Stale verification note: “Velvet `main` has no bundle catalog page.” That finding is incorrect for current `origin/main` `abf1e23`, which has BundlesPage, BundleDetailsPage, and bundle routes.

Do not commit the stale worktree. Do not treat its screenshots or coupon-UI checkout flow as recovery evidence.
