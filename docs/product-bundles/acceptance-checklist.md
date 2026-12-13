# VELVET Sets — Acceptance Checklist

**35 Test Cases from Requirements + Regression**

Each test must PASS before Phase 2 complete.

---

## A. Backward Compatibility (Existing Bundles)

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 1 | **Legacy bundle loads** | GET `/api/admin/bundles` returns bundles created before migration | Bundle has `type: 'fixed'`, all original fields intact |
| 2 | **Legacy bundle edit** | PATCH `/api/admin/bundles/:id` on legacy bundle | Saves successfully, type remains 'fixed', pricing recalculated |
| 3 | **Legacy bundle public** | GET `/api/bundles` includes legacy bundle | Listed with correct pricing, availability |

---

## B. Fixed Bundle — Create & Pricing

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 4 | **Fixed bundle create** | POST `/api/admin/bundles` with `type: 'fixed'`, components | 201, bundle returned with pricing |
| 5 | **Fixed bundle pricing — auto_sum** | Components: A($40)×1, B($35)×2, mode=auto_sum | subtotal=110, final=110, savings=0 |
| 6 | **Fixed bundle pricing — percent_discount** | Same components, mode=percent_discount, discount=10% | subtotal=110, final=99, savings=11 |
| 7 | **Fixed bundle pricing — fixed_discount** | Same, mode=fixed_discount, discount=20 | subtotal=110, final=90, savings=20 |
| 8 | **Fixed bundle pricing — fixed_price** | Same, mode=fixed_price, fixedPrice=60 | subtotal=110, final=60, savings=50 |
| 9 | **Negative total prevented** | fixed_discount > subtotal | finalPrice = 0 (never negative) |

---

## C. Fixed Bundle — Variant Controls

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 10 | **Fixed variant (required)** | Component: product=A, fixed_variant_id=v1, customer_selectable_variants=[] | Customer sees only v1, cannot change |
| 11 | **Customer-selectable variants** | Component: product=A, customer_selectable_variants=[v1,v2] | Storefront shows v1/v2 selector, price updates |
| 12 | **Allowed sizes filter** | Component: allowed_sizes=['M','L'] | Only variants with size M or L shown |
| 13 | **Allowed colors filter** | Component: allowed_colors=['Red','Blue'] | Only variants with matching color shown |
| 14 | **Variant validation server-side** | Order with variant not in allowed list | 409 "Invalid variant for bundle component" |

---

## D. Customizable Bundle — Create & Groups

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 15 | **Customizable bundle create** | POST with type=customizable, 3 groups | 201, groups + items returned |
| 16 | **Group minimum selections** | Group "Top": min=1, max=2, 3 products | Customer must select ≥1, ≤2 |
| 17 | **Group maximum selections** | Group "Accessories": min=0, max=3 | Customer may select 0-3 |
| 18 | **Multiple groups** | Groups: Top, Pants, Hijab (all required) | All 3 groups must have valid selections |
| 19 | **Optional group** | Group "Gift Wrap": required=false, min=0 | Bundle valid even if group empty |
| 20 | **Quantity constraints per choice** | Group item: min_qty=1, max_qty=2 | Customer qty clamped to range |

---

## E. Customizable Bundle — Dynamic Pricing

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 21 | **Dynamic pricing — selection change** | Configure page: select different product in group | Price updates via `/api/bundles/:id/price` |
| 22 | **Dynamic pricing — variant change** | Select different variant for chosen product | Price updates with variant price |
| 23 | **Dynamic pricing — quantity change** | Increase qty on selection | Price updates × quantity |
| 24 | **Server validates final price** | Checkout with customizable bundle | Server recomputes, ignores client total |

---

## F. Discounts & Price Changes

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 25 | **Percentage discount on bundle** | Bundle mode=percent_discount, 15% | Final = subtotal × 0.85 |
| 26 | **Fixed discount on bundle** | Bundle mode=fixed_discount, 25 | Final = subtotal - 25 |
| 27 | **Product price change updates future bundles** | Update product price, re-price bundle | New price reflected in bundle subtotal |
| 28 | **Existing order snapshot unchanged** | Create order → edit bundle price → re-fetch order | Order line shows original prices |

---

## G. Inventory & Availability

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 29 | **Required item out of stock** | Fixed bundle: component variant stock=0 | Bundle unavailable, not in public list |
| 30 | **Optional item out of stock** | Customizable: one choice variant stock=0 | That choice hidden, others available |
| 31 | **Group minimum not met** | Customizable: required group, all choices OOS | Bundle unavailable |
| 32 | **Concurrent stock protection** | Two users add last-in-stock bundle item | Second gets unavailable at checkout |

---

## H. Security & Validation

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 33 | **Tampered price rejected** | Order POST with bundle price=0.01 | Server uses correct price, order total correct |
| 34 | **Unauthorized component rejected** | Order with productId not in bundle | 409 "Invalid bundle configuration" |
| 35 | **Invalid variant rejected** | Order with variantId not in allowed list | 409 |
| 36 | **Cross-tenant product rejected** | Bundle references product from other company | 400 on create; 409 on order |

---

## I. Cart & Checkout

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 37 | **Add fixed bundle to cart** | POST `/api/cart` with bundleId + variant selections | Cart item has bundleType='fixed', bundleInstanceId |
| 38 | **Add customizable bundle to cart** | POST with bundleSelections | Cart item has bundleType='customizable', bundleSelections |
| 39 | **Multiple configurations same bundle** | Add bundle twice with different variants | Two cart items, different bundleInstanceId |
| 40 | **Bundle + individual product in cart** | Cart has bundle + standalone product | Both present, priced independently |
| 41 | **Checkout creates order** | POST `/api/orders` with bundle cart items | 201, order has bundle snapshot |

---

## J. Order Snapshot & History

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 42 | **Order snapshot — fixed bundle** | Order with fixed bundle | bundleComponents[] with all component details |
| 43 | **Order snapshot — customizable** | Order with customizable bundle | bundleSelections{} with group choices |
| 44 | **Discount allocation stored** | Order with bundle discount | bundleDiscountAllocation sums to bundle discount |
| 45 | **Historical order immutable** | Edit bundle after order → fetch my-orders | Original prices, components, discount unchanged |
| 46 | **Bundle deactivate after order** | Deactivate bundle → fetch historical order | Order still shows bundle as purchased |

---

## K. Returns & Cancellations

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 47 | **Full cancellation** | Order status → cancelled | Loyalty points reversed, order status updated |
| 48 | **Partial refund (if supported)** | Refund one component of fixed bundle | Refund = component line total - allocated discount |
| 49 | **Inventory restoration (N/A)** | Cancel order → check stock | No change (stock not deducted on develop) |

---

## L. Multi-Tenant Isolation

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 50 | **Tenant A cannot see Tenant B bundles** | API call with Tenant A token, Tenant B bundle ID | 404 |
| 51 | **Tenant A cannot use Tenant B products in bundle** | Create bundle with cross-tenant productId | 400 |
| 52 | **Public API scoped to company** | GET `/api/bundles` without auth | Only bundles for resolved company |

---

## M. Localization & UI

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 53 | **AR labels — fixed bundle** | Storefront AR locale | "مجموعة ثابتة", "السعر النهائي", "وفّر" |
| 54 | **AR labels — customizable** | Storefront AR locale | "مجموعة قابلة للتخصيص", group titles in AR |
| 55 | **EN labels** | Storefront EN locale | "Fixed Bundle", "Customizable Bundle", "Final price" |
| 56 | **RTL layout** | AR locale | Right-to-left, mirrored components |
| 57 | **Mobile responsive** | Viewport < 640px | Stacked groups, touch-friendly selectors |
| 58 | **Desktop layout** | Viewport > 1024px | Side-by-side or grid, hover states |

---

## N. Regression (Existing Features)

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 59 | **Individual product cart/checkout** | Add product (not bundle) → checkout | Works unchanged |
| 60 | **Product sale price + bundle** | Product on sale, in bundle | Bundle uses sale price |
| 61 | **Coupon on bundle order** | Apply coupon at checkout with bundle | Coupon discount on order subtotal |
| 62 | **Automatic discounts on products** | Auto-discount on product, also in bundle | Auto-discount NOT applied to bundle line |
| 63 | **EB Points on bundle order** | Redeem points on bundle order | Points discount on payable subtotal |

---

## O. Full Journey (Playwright)

| # | Test | Description | Expected |
|---|------|-------------|----------|
| 64 | **Fixed bundle E2E** | Admin create → publish → storefront view → select variants → add to cart → checkout → verify order | All steps pass, order correct |
| 65 | **Customizable bundle E2E** | Admin create groups → publish → storefront configure → select all groups → add to cart → checkout → verify order | All steps pass, order correct |
| 66 | **Mixed cart E2E** | Bundle + individual product → checkout | Order has both, totals correct |

---

## Test Execution Matrix

| Environment | Tests |
|-------------|-------|
| API Unit (Jest/Vitest) | 1-9, 15-18, 25-28, 33-36, 50-52 |
| API Integration | 10-14, 19-24, 29-32, 37-46, 59-63 |
| CPanel UI (Playwright) | 53-58 (admin) |
| Storefront UI (Playwright) | 53-58 (public) |
| E2E (Playwright) | 64-66 |

---

## Pass Criteria

- [ ] All 66 tests PASS
- [ ] Zero regressions in existing product-bundles.test.js (35 tests)
- [ ] Zero console errors in browser during E2E
- [ ] All API responses < 500ms (p95)
- [ ] Bundle pricing matches server calculation exactly
- [ ] AR/EN strings complete (no missing translations)
- [ ] RTL no horizontal overflow on mobile