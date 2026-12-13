# VELVET Sets — Implementation Task Order

**Source:** `plan.md` | **Status:** Not Started | **Phase:** 1 Audit Complete → 2 Implementation

---

## Phase 2a: Database & API Core (Backend)

### T001: Database Migration
- [ ] Create migration `038_velvet_sets_evolution.sql`
- [ ] Add `type` column to `product_bundles` (default `'fixed'`, CHECK constraint)
- [ ] Add fixed-bundle extension columns to `product_bundle_items`:
  - `fixed_variant_id`, `customer_selectable_variants`, `allowed_sizes`, `allowed_colors`, `is_required`
- [ ] Create `product_bundle_groups` table
- [ ] Create `product_bundle_group_items` table
- [ ] Indexes + RLS policies for new tables
- [ ] Verify migration runs cleanly on develop

### T002: Schema Validation Updates (`api/src/bundles/schema.js`)
- [ ] Add `type` field to `normalizeBundle` (default `'fixed'`)
- [ ] Extend `validateBundleItems` for new fixed-bundle item fields
- [ ] Add `validateBundleGroups(groups, products)` for customizable
- [ ] Add `validateBundleGroupItems(groupItems, products)` for group choices
- [ ] Update `sanitizeBundleInput` to handle:
  - `type` field
  - Conditional: fixed items vs groups
  - New item fields (nullable)
  - Group validation (min/max, required, unique products per group)
- [ ] Unit tests for new validation rules

### T003: Pricing Engine Updates (`api/src/bundles/bundlePricing.js`)
- [ ] Add `type` to bundle object handling
- [ ] `priceFixedBundle(bundle, items, products)` — wraps current logic
- [ ] `priceCustomizableBundle(bundle, selections, products)`:
  - Input: `{ groupId: { productId, variantId, quantity } }`
  - Validates selections against groups
  - Sums selected choice prices
  - Applies pricing mode
- [ ] `priceBundle(bundle, items, products)` — dispatches by type
- [ ] `deriveBundleAvailability` for both types
- [ ] Export new functions for order validation
- [ ] Unit tests: fixed + customizable pricing, all 4 modes

### T004: Admin API Routes (`api/src/routes/adminBundles.js`)
- [ ] Update `sanitizeBundleInput` call with new context
- [ ] Handle `type` in create/update
- [ ] For fixed: upsert `product_bundle_items` with new fields
- [ ] For customizable: upsert `product_bundle_groups` + `product_bundle_group_items`
- [ ] Replace `replaceBundleItems` with type-aware persistence
- [ ] `findBundle` loads groups + group_items for customizable
- [ ] Response includes `type`, groups, group_items
- [ ] Activity log includes type

### T005: Public API Routes (`api/src/routes/publicBundles.js`)
- [ ] `activeBundles` filters by `isActive` + schedule + `type`
- [ ] `pricedBundle` calls `priceBundle` (handles both types)
- [ ] GET `/` returns type field
- [ ] GET `/:id` returns groups + group_items for customizable
- [ ] Availability filter works for both types

### T006: Order Validation (`api/src/routes/orders.js`)
- [ ] `hasUnavailableBundle` handles customizable type
- [ ] `priceBundleLine` validates customizable selections:
  - All required groups present
  - Selections within allowed products/variants
  - Quantities within min/max
  - Min/max selections per group met
- [ ] Server computes price (ignores client price)
- [ ] Snapshot `bundleSelections` + `bundleDiscountAllocation`
- [ ] Discount allocation algorithm (proportional, roundMoney)
- [ ] Store allocation in order line

### T007: Data Store Repositories (`api/src/data/store.js`)
- [ ] Add `productBundleGroupRepository`
- [ ] Add `productBundleGroupItemRepository`
- [ ] Normalizers for new tables
- [ ] `getByCompany`, `findByCompany` for both
- [ ] Include in `currentStoreSnapshot` for persistence

---

## Phase 2b: CPanel Admin UI

### T008: Admin List Page (`cpanel/src/pages/AdminProductBundlesPage.jsx`)
- [ ] Add "Type" column to table
- [ ] Add type filter dropdown (All / Fixed / Customizable)
- [ ] Map `isActive` → status badge (Published / Inactive)
- [ ] Add "Draft" and "Archived" status support (new fields)
- [ ] Display order column + sort

### T009: Common Form Fields
- [ ] Add `nameAr` field (required, RTL input)
- [ ] Add `status` select: Draft / Published / Inactive / Archived
- [ ] Add `displayOrder` number input
- [ ] Add `type` radio: Fixed / Customizable
- [ ] Media picker for image (integrate with websiteMedia if available)
- [ ] Conditional render: fixed editor vs group editor

### T010: Fixed Bundle Component Editor
- [ ] Extend item row with new columns:
  - Fixed Variant (select, disables customer choice)
  - Customer Selectable Variants (multi-select / checkbox list)
  - Allowed Sizes (multi-select)
  - Allowed Colors (multi-select)
  - Required checkbox (default checked)
- [ ] Variant options update when product changes
- [ ] Validation: if fixed variant set, customer-selectable empty; vice versa
- [ ] Preview pricing updates on variant/quantity change

### T011: Customizable Bundle Group Editor
- [ ] Group list: +Add Group button
- [ ] Group card: Title EN, Title AR, Required checkbox, Min, Max, Sort
- [ ] Within group: +Add Product button
- [ ] Product row: Product select, Variant (optional), Qty, Min Qty, Max Qty, Allowed Variants, Allowed Sizes, Allowed Colors
- [ ] Drag-drop reorder (groups + products) — defer to later if complex
- [ ] Validation: required groups have min ≥ 1, max ≥ min

### T012: Form Submission & Integration
- [ ] `payloadFromDraft` builds correct payload for type
- [ ] Fixed: includes new item fields
- [ ] Customizable: includes groups + group_items arrays
- [ ] API calls updated for new fields
- [ ] Success/error handling
- [ ] Edit mode loads existing groups/items correctly

---

## Phase 2c: CPanel Storefront (Public Bundle Pages)

### T013: Bundles Listing (`cpanel/src/pages/BundlesPage.jsx`)
- [ ] Add type badge to BundleCard: "Fixed Bundle" / "Customizable Bundle"
- [ ] Localized labels
- [ ] Filter by type (optional)

### T014: Fixed Bundle Detail (`cpanel/src/pages/BundleDetailsPage.jsx`)
- [ ] Show variant selectors for items with `customer_selectable_variants`
- [ ] Dynamic price update on variant change (call `/api/bundles/:id/price`)
- [ ] Quantity selectors where allowed
- [ ] "Add to Cart" sends bundleId + variant selections
- [ ] Disabled if unavailable

### T015: Customizable Bundle Configure Page (NEW: `cpanel/src/pages/BundleConfigurePage.jsx`)
- [ ] Route: `/bundles/:slug/configure`
- [ ] Fetch bundle with groups + group_items
- [ ] Render groups as accordion/stepper
- [ ] Each group: product cards for allowed choices
- [ ] Selection UI: radio (single) or checkbox (multi) per product
- [ ] Variant + quantity per selection
- [ ] Live price: debounced call to `/api/bundles/:id/price` with selections
- [ ] Validation: required groups complete, min/max met
- [ ] "Add to Cart" enabled only when valid
- [ ] Cart payload: bundleId, bundleType: 'customizable', bundleSelections

### T016: Pricing Preview API Endpoint
- [ ] Add `POST /api/bundles/:id/price` to `publicBundles.js`
- [ ] Accepts selections (fixed: variant overrides; customizable: group choices)
- [ ] Returns priced bundle with subtotal, finalPrice, savings, availability
- [ ] Used by detail/configure pages for live updates

---

## Phase 2d: Cart & Order Integration

### T017: Cart Schema Extension (`api/src/routes/cart.js` + store.js)
- [ ] Cart item accepts `bundleType`, `bundleSelections`, `bundleInstanceId`
- [ ] `bundleInstanceId` generated on bundle add (UUID)
- [ ] Multiple configurations of same bundle = separate cart items
- [ ] Cart GET returns enriched items with bundle preview

### T018: Add Bundle to Cart (Storefront → Cart API)
- [ ] CPanel: `BundleDetailsPage` / `BundleConfigurePage` call cart PUT
- [ ] velvet-front-end: new bundle add-to-cart action
- [ ] Server validates bundle still available at cart add

### T019: Order Creation — Bundle Snapshot
- [ ] Verify `bundleComponents` (fixed) and `bundleSelections` (customizable) stored
- [ ] Verify `bundleDiscountAllocation` computed and stored
- [ ] Test: tampered client price rejected
- [ ] Test: historical order unchanged after bundle edit

### T020: Order Detail / History
- [ ] Admin order view shows bundle components/selections
- [ ] Customer my-orders shows bundle breakdown
- [ ] Discount allocation visible for refund reference

---

## Phase 2e: velvet-front-end Storefront

### T021: Bundle Routes & Pages
- [ ] Add routes: `/bundles`, `/bundles/:slug`, `/bundles/:slug/configure`
- [ ] `BundlesPage` — listing with type badges, AR/EN, RTL
- [ ] `BundleDetailPage` — fixed bundle with variant selection
- [ ] `BundleConfigurePage` — customizable with group selection
- [ ] Reuse VELVET design system (ProductCard, ShopFilterBar patterns)

### T022: API Integration
- [ ] `fetchPublicBundles`, `fetchPublicBundle` utilities
- [ ] `priceBundle` mutation for live pricing
- [ ] `addBundleToCart` action (uses cart API)

### T023: Localization & RTL
- [ ] All strings in i18n copy files (AR/EN)
- [ ] RTL layout verified
- [ ] Arabic numerals if needed

### T024: Responsive Design
- [ ] Mobile: stacked group accordion
- [ ] Desktop: side-by-side or grid
- [ ] Touch-friendly variant selectors

---

## Phase 3: Testing (Automated)

### T025: Unit Tests (API)
- [ ] Migration 038 applies cleanly
- [ ] Schema validation: type, groups, item fields
- [ ] Pricing: fixed (all 4 modes), customizable (all 4 modes)
- [ ] Availability: fixed + customizable
- [ ] Discount allocation math (sums exactly)

### T026: Integration Tests (API)
- [ ] Admin CRUD fixed bundle with new fields
- [ ] Admin CRUD customizable bundle with groups
- [ ] Public list/detail returns correct structure
- [ ] Order creation: fixed + customizable
- [ ] Order rejects invalid selections
- [ ] Order rejects tampered price
- [ ] Historical snapshot preserved
- [ ] Tenant isolation

### T027: CPanel UI Tests
- [ ] List page: type filter, status badges
- [ ] Create fixed bundle: all new fields work
- [ ] Create customizable bundle: groups + items
- [ ] Edit legacy bundle → type defaults to fixed
- [ ] Edit fixed → switch to customizable (or vice versa) — validate conversion

### T028: Storefront Tests (CPanel + velvet-front-end)
- [ ] Bundles listing loads
- [ ] Fixed detail: variant selection updates price
- [ ] Fixed detail: add to cart works
- [ ] Customizable configure: group validation
- [ ] Customizable configure: live price updates
- [ ] Customizable configure: add to cart works
- [ ] AR/EN toggle works
- [ ] RTL layout correct
- [ ] Mobile viewport works

### T029: End-to-End (Playwright)
- [ ] Full journey: create fixed bundle → publish → storefront view → add to cart → checkout → order snapshot
- [ ] Full journey: create customizable bundle → publish → storefront configure → add to cart → checkout → order snapshot
- [ ] Multiple bundles in cart
- [ ] Bundle + individual product in cart
- [ ] Coupon applied to order with bundle
- [ ] Order cancellation → loyalty points reversed

### T030: Regression Tests
- [ ] Existing product (non-bundle) cart/checkout still works
- [ ] Existing bundle orders readable
- [ ] Product price change → future bundle price updates
- [ ] Automatic discounts on products unaffected
- [ ] Coupons on non-bundle orders unaffected

---

## Task Dependencies

```
T001 → T002, T003, T004, T005, T006, T007
T002 → T003, T004
T003 → T004, T005, T006
T004 → T008, T009, T010, T011, T012
T005 → T013, T014, T015, T016
T006 → T018, T019
T007 → T004, T005, T006
T008-012 → T013-016
T016 → T014, T015
T017 → T018
T018 → T019
T019 → T020
T021-024 ← T013-016 (parallel, separate repo)
T025-030 ← all above
```

---

## Parallelization Opportunities

| Group | Tasks | Can Run In Parallel |
|-------|-------|---------------------|
| DB + Core API | T001-T007 | T002/T003 after T001; T004/T005/T006/T007 after T002,T003 |
| CPanel UI | T008-T012 | T008/T009 after T004; T010/T011 after T009 |
| CPanel Storefront | T013-T016 | T013/T014 after T005; T015/T016 after T005 |
| Cart/Orders | T017-T020 | T017 after T004; T018 after T017; T019 after T006 |
| velvet-front-end | T021-T024 | Independent repo; starts after T005 API ready |
| Tests | T025-T030 | After corresponding implementation complete |

---

## Estimated Effort (Developer Days)

| Task Group | Est. Days |
|------------|-----------|
| T001-T007 (DB + API Core) | 5-7 |
| T008-T012 (CPanel Admin) | 4-5 |
| T013-T016 (CPanel Storefront) | 3-4 |
| T017-T020 (Cart/Orders) | 2-3 |
| T021-T024 (velvet-front-end) | 4-5 |
| T025-T030 (Tests) | 4-5 |
| **Total** | **22-29 days** |

---

## Definition of Done per Task

- [ ] Code complete + lint pass
- [ ] Unit tests added + passing
- [ ] Integration test added (where applicable)
- [ ] Manual verification on develop
- [ ] No regression in existing bundle tests
- [ ] Documentation updated (inline comments)