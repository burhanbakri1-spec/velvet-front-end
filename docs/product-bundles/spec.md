# VELVET Product Bundles — Current Implementation Map (Phase 1 Audit)

**Source repos:**
- Frontend (storefront): `C:\Users\jamal2000\Documents\velvet-front-end`
- Platform / API / CPanel: `C:\Users\jamal2000\Documents\EP_Chemical\eb-chemical-platform`

**Audit date:** 2026-10-24

---

## 1. Admin Route / Component

| Item | Path / File |
|------|-------------|
| Admin list page | `/admin/product-bundles` → `cpanel/src/pages/AdminProductBundlesPage.jsx` |
| Admin create/edit form | Same page (inline modal-style form) |
| Public bundles listing | `/bundles` (storefront) → `cpanel/src/pages/BundlesPage.jsx` |
| Public bundle detail | `/bundles/:slug` → `cpanel/src/pages/BundleDetailsPage.jsx` |
| Navigation entry | `cpanel/src/data/adminNavigation.js` line 75: `existing("admin-product-bundles", "Bundles", "الحزم", "packageOpen")` |
| Permission guard | `cpanel/src/utils/roles.js` line 115: `"admin-product-bundles": ["products.view"]` |

---

## 2. API Routes

| Route | File | Methods | Auth |
|-------|------|---------|------|
| Admin bundles CRUD | `api/src/routes/adminBundles.js` | GET, POST, PATCH, DELETE | `requireAuth` + `bundleRead`/`bundleWrite` (permissions: `products.view`, `products.manage`, `products.update`, `products.create`) |
| Public bundles list | `api/src/routes/publicBundles.js` | GET | `optionalAuth` |
| Public bundle detail | `api/src/routes/publicBundles.js` | GET `/:bundleId` | `optionalAuth` |
| Mount points | `api/src/server.js` lines 234-235 | `/api/admin/bundles`, `/api/bundles` | — |

**Admin permissions:**
- Read: `products.view` OR `products.manage` OR `products.update`
- Write: `products.manage` OR `products.update` OR `products.create`

---

## 3. Storage / Database Schema

### Migration: `api/supabase/migrations/037_product_bundles.sql`

```sql
-- product_bundles
create table public.product_bundles (
  id text primary key,
  company_id text not null references public.companies(id) on delete cascade,
  slug text not null,
  name text not null default '',
  description text not null default '',
  pricing_mode text not null default 'auto_sum'
    check (pricing_mode in ('auto_sum', 'percent_discount', 'fixed_discount', 'fixed_price')),
  discount_value numeric(12,2) not null default 0 check (discount_value >= 0),
  fixed_price numeric(12,2) check (fixed_price is null or fixed_price >= 0),
  image_url text not null default '',
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by text not null default '',
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_bundles_company_slug_unique unique (company_id, slug),
  constraint product_bundles_company_id_unique unique (company_id, id),
  constraint product_bundles_schedule_check check (starts_at is null or ends_at is null or starts_at <= ends_at)
);

-- product_bundle_items
create table public.product_bundle_items (
  id text primary key,
  company_id text not null references public.companies(id) on delete cascade,
  bundle_id text not null references public.product_bundles(id) on delete cascade,
  product_id text not null,
  variant_id text not null default '',
  quantity integer not null default 1 check (quantity >= 1),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_bundle_items_company_id_unique unique (company_id, id),
  constraint product_bundle_items_company_bundle_product_variant_unique unique (company_id, bundle_id, product_id, variant_id)
);
```

**RLS policies:** Both tables scoped to `company_id = current_setting('app.current_company_id', true)`.

### In-memory repositories (store.js)

- `productBundleRepository = new TenantRepository(productBundles)`
- `productBundleItemRepository = new TenantRepository(productBundleItems)`

Normalization functions:
- `normalizeProductBundleRecord` (store.js:484-501)
- `normalizeProductBundleItemRecord` (store.js:503-513)

---

## 4. Bundle Schema (API)

**Bundle fields (from schema.js + admin form):**
| Field | Type | Required | Notes |
|-------|------|----------|-------|
| id | string | generated | UUID |
| slug | string | yes | lowercase, kebab-case, unique per company |
| name | string | yes | EN name, max 160 |
| nameAr | string | no | Arabic name, max 160 (stored as `nameAr` in admin form, not in DB yet) |
| description | string | no | max 2000 |
| pricingMode | enum | yes | `auto_sum` \| `percent_discount` \| `fixed_discount` \| `fixed_price` |
| discountValue | number | conditional | ≥0, ≤100 for percent_discount |
| fixedPrice | number | conditional | >0 required for fixed_price mode |
| imageUrl | string | no | max 1000, raw URL input |
| isActive | boolean | default true | Admin toggles; soft delete via PATCH/DELETE |
| startsAt / endsAt | ISO timestamp | no | Scheduling window |
| items[] | array | yes | Min 1, max 50 items |

**Bundle Item fields:**
| Field | Type | Required | Notes |
|-------|------|----------|-------|
| productId | string | yes | Must exist in company catalog, active |
| variantId | string | no | Must belong to product if provided |
| quantity | integer | default 1 | ≥1 |
| sortOrder | integer | default 0 | Display ordering |

**Validation rules (schema.js):**
- Unique product+variant per bundle
- Product must be active and belong to company
- Variant must belong to product
- Fixed price mode requires positive fixedPrice
- Percent discount ≤ 100
- Slug uniqueness per company

---

## 5. Pricing Logic (bundlePricing.js)

### Pricing Modes
| Mode | Formula |
|------|---------|
| `auto_sum` | `final = subtotal` |
| `percent_discount` | `final = subtotal × (1 - discountValue/100)` |
| `fixed_discount` | `final = max(0, subtotal - discountValue)` |
| `fixed_price` | `final = fixedPrice` (ignores components) |

### Subtotal Calculation
```javascript
subtotal = Σ (unitPrice × quantity)  // unitPrice from resolveRetailUnitPrice
```

### resolveRetailUnitPrice (retailPricing.js)
- Base price = variant.price || product.price
- Sale price = variant.salePrice || product.salePrice (if valid schedule)
- unitPrice = salePrice if on sale, else basePrice
- Variant wholesalePrice used only for trader accounts (separate path)

### Savings
`savings = max(0, subtotal - finalPrice)`

### Availability
Derived from component product/variant active/visible flags only.
**No stock gating** — current develop retail orders do not deduct stock.

### Server-side repricing
- `priceBundle(bundle, items, products)` called on:
  - Admin create/update (returns priced bundle)
  - Public list/detail (filters unavailable)
  - Order creation (reprices, rejects tampered prices)

---

## 6. Product/Variant Relationship

- Bundle items reference `product_id` + optional `variant_id`
- Variant resolution: exact `variantId` match first, then fallback by size/color
- Product must be active (`isActive !== false`) and not trashed
- Variant must be visible (`isVariantVisible` checks stock > 0, active flags)

---

## 7. Inventory Behavior

**Current:** NO bundle inventory. Availability = all components active + visible.
- Stock levels do NOT gate availability (orders don't deduct stock on develop)
- No reservation engine
- No parallel bundle stock table

**Variant visibility gate:** `isVariantVisible(variant)` checks:
- `variant.isActive !== false`
- `variant.visible !== false`
- `variant.stock > 0` (for variants with stock tracking)

---

## 8. Storefront Exposure (CPanel)

**Public routes (cpanel):**
- `GET /bundles` → `BundlesPage.jsx` — lists active+available bundles with card UI
- `GET /bundles/:slug` → `BundleDetailsPage.jsx` — detail page with image, pricing, components, "Add to cart"

**Bundle Card shows:**
- Image, name (localized), "Product bundle" badge
- Final price, strikethrough subtotal if savings > 0
- Savings line: "Save X ILS" / "وفّر X ILS"
- Availability badge
- "View bundle" button

**Bundle Detail shows:**
- Hero image (1:1 aspect, rounded)
- Name, description
- Final price + strikethrough subtotal + savings
- Availability
- "Add to cart" button (disabled if unavailable)
- Components list: name, size, color, qty, line total

**Storefront integration (velvet-front-end):** **NOT YET IMPLEMENTED** — no bundle routes, no bundle components in ProductsPage, no cart integration.

---

## 9. Cart / Order Integration

### Cart (`api/src/routes/cart.js`)
- Simple per-user item array: `cartRepository` (Map keyed by `companyId:userId`)
- Items can have `bundleId`, `bundleSlug`, `bundleName`
- No bundle-specific logic in cart routes

### Order Creation (`api/src/routes/orders.js`)
- Accepts items with `bundleId` / `bundleSlug`
- `priceBundleLine(item, companyId)` — server-authoritative repricing
- Validates bundle exists, active, available
- Snapshots components into order line:
  ```javascript
  bundleComponents: priced.items.map(component => ({
    productId, productName, slug, variantId, size, colorName,
    quantity, unitPrice, lineTotal
  }))
  ```
- Order line fields for bundles:
  - `bundleId`, `bundleSlug`, `bundleName`
  - `bundleSubtotal`, `bundleSavings`
  - `bundleComponents[]` (full snapshot)
  - `price` = final bundle price, `lineTotal` = price × quantity
- Rejects unavailable bundles (409)
- Ignores client-submitted price (test: "checkout ignores tampered client bundle price")

### Historical Order Snapshot Preservation
- Test confirms: editing/deactivating bundle after order does NOT change historical order line
- Order retains original `bundleName`, `bundleComponents`, `price`, `bundleSubtotal`, `bundleSavings`

---

## 10. Discount Stacking (Current Behavior)

| Discount Type | Applies to Bundles? | Stacking |
|---------------|---------------------|----------|
| Product sale price | Yes — via `resolveRetailUnitPrice` | Base for subtotal |
| Automatic discounts | **No** — bundle lines skip `priceRetailOrder` auto-discount logic | Not applied to bundle lines |
| Coupons | **Not tested** — `enforceItemPrices` only applies coupons to non-bundle items | Unknown |
| EB Points | **Not tested** — only for non-trader customers | Unknown |

**Key finding:** Bundle pricing is computed as a unit. Automatic discounts target individual product lines, not bundle lines. Coupon/points logic in `enforceItemPrices` filters `item.bundleId` items into separate `priceBundleLine` path.

---

## 11. Returns / Cancellations

**Current order lifecycle (orders.js):**
- Statuses: "Awaiting Employee Review" → "completed"/"confirmed"/"paid" / "cancelled"/"refunded"/"returned"
- `applyLoyaltyForStatus` handles points reversal on cancellation
- `DELETE /orders/:id` — hard delete (with FK check), then applies loyalty reversal for "Cancelled"

**Bundle-specific return logic:** NONE EXISTS.
- No partial refund allocation across bundle components
- No inventory restoration (stock not deducted anyway)
- No component-level return tracking

---

## 12. Permissions

| Action | Required Permission |
|--------|---------------------|
| View bundles list | `products.view` |
| Create bundle | `products.create` OR `products.manage` OR `products.update` |
| Edit bundle | `products.update` OR `products.manage` |
| Deactivate bundle | `products.update` OR `products.manage` |
| Public browse | None (optionalAuth) |

**Tenant isolation:** Enforced via RLS (`company_id = current_setting('app.current_company_id')`) and repository `getByCompany(companyId)`.

---

## 13. Media / Image Handling

- Current: `imageUrl` text field (manual URL input)
- No media library/picker integration detected in bundle forms
- `placeholderImage` fallback from `cpanel/src/data/products.js`
- Storefront uses `preferWebpUploadUrl` for company logo, but bundles use raw `imageUrl`

---

## 14. Tests (api/test/product-bundles.test.js)

35 test cases covering:
- Pricing mode normalization
- Subtotal/final/savings math
- Component resolution & availability
- Admin CRUD + tenant isolation
- Validation (missing product, empty items, duplicate components)
- Public list/detail (active+available only)
- Order creation with bundle lines (repricing, snapshot)
- Tampered price rejection
- Historical snapshot preservation
- Component unavailability blocks order
- Duplicate component rejection
- All 4 pricing modes on create
- Migration 037 existence

---

## 15. What Can Be Reused Unchanged

| Area | Status |
|------|--------|
| Database schema (037) | ✅ Additive evolution only |
| `bundlePricing.js` core math | ✅ Extend for new modes |
| `schema.js` validation | ✅ Extend for new fields |
| `adminBundles.js` routes | ✅ Extend for type field |
| `publicBundles.js` routes | ✅ Filter by type + availability |
| Order bundle line snapshot | ✅ Extend for customizable bundles |
| Tenant isolation / RLS | ✅ Unchanged |
| Permission model | ✅ Extend if needed |
| CPanel list page + table | ✅ Add type column |
| Public bundle card/detail | ✅ Add type badge |

---

## 16. What Must Be Extended

| Area | Change Required |
|------|-----------------|
| Bundle schema | Add `type: 'fixed' \| 'customizable'` (default 'fixed' for legacy) |
| Bundle items | For fixed: add `fixedVariantId`, `customerSelectableVariants`, `allowedSizes`, `allowedColors` |
| New table | `product_bundle_groups` for customizable bundle selection groups |
| New table | `product_bundle_group_items` for group→product mapping with rules |
| Pricing | Dynamic pricing for customizable (sum of selected components) |
| Availability | Per-choice availability for customizable groups |
| Admin form | Toggle between fixed component editor / group editor |
| Storefront | New detail page for customizable (group selection UI) |
| Cart | Store group selections + chosen variants |
| Order snapshot | Store selected group choices + variants |
| Validation | Server-side verify group min/max, allowed products, variants |

---

## 17. Migration / Backward Compatibility Plan

1. **Add `type` column** to `product_bundles` with default `'fixed'`
2. **Legacy bundles** (no type) → treat as `'fixed'`
3. **New optional fields** on `product_bundle_items` for fixed-bundle variant controls (nullable)
4. **New tables** for customizable bundles (groups, group_items) — additive only
5. **Admin form** detects `type` and renders appropriate editor
6. **Public API** returns `type` field; storefront renders accordingly
7. **Pricing** uses same `priceBundle` but for customizable sums only selected items

---

## 18. Git Status (velvet-front-end)

```
On branch main
Your branch is up to date with origin/main.

nothing to commit, working tree clean
```

## 19. Git Status (eb-chemical-platform)

```
On branch develop
Your branch is up to date with origin/develop.

nothing to commit, working tree clean
```

---

## 20. Key Files to Modify (Summary)

| File | Purpose |
|------|---------|
| `api/supabase/migrations/037_product_bundles.sql` | Add `type` column, new tables |
| `api/src/bundles/schema.js` | Extend validation for type, groups, variant controls |
| `api/src/bundles/bundlePricing.js` | Extend pricing for customizable, variant selection |
| `api/src/routes/adminBundles.js` | Handle type, groups, new fields |
| `api/src/routes/publicBundles.js` | Filter/price by type |
| `api/src/routes/orders.js` | Validate customizable selections, snapshot groups |
| `cpanel/src/pages/AdminProductBundlesPage.jsx` | Dual-mode form (fixed vs customizable) |
| `cpanel/src/pages/BundleDetailsPage.jsx` | Render customizable group selection |
| `cpanel/src/pages/BundlesPage.jsx` | Add type badge to cards |
| `velvet-front-end` | New storefront bundle pages (Phase 2) |