# VELVET Sets — Upgrade Plan (Phase 1 → Phase 2)

**Based on:** `spec.md` (Current Implementation Map)
**Goal:** Evolve existing Product Bundles into **VELVET Sets** supporting:
1. **Fixed Bundle** — admin-defined exact components, customer may only select allowed variants
2. **Customizable Bundle** — selection groups (Top, Pants, Hijab, Accessories) with min/max rules

**Constraint:** Zero breaking changes. Existing bundles continue working.

---

## 1. Data Model Evolution

### 1.1 Bundle Type Field
```sql
-- ALTER TABLE product_bundles ADD COLUMN type text NOT NULL DEFAULT 'fixed'
-- CHECK (type IN ('fixed', 'customizable'))
```
- Legacy bundles (no type) → `'fixed'`
- New bundles: explicit type at creation

### 1.2 Fixed Bundle Item Extensions (product_bundle_items)
```sql
-- All nullable, additive
ALTER TABLE product_bundle_items ADD COLUMN fixed_variant_id text;
ALTER TABLE product_bundle_items ADD COLUMN customer_selectable_variants text[];  -- variant IDs customer may choose
ALTER TABLE product_bundle_items ADD COLUMN allowed_sizes text[];               -- size values
ALTER TABLE product_bundle_items ADD COLUMN allowed_colors text[];              -- color values
ALTER TABLE product_bundle_items ADD COLUMN is_required boolean NOT NULL DEFAULT true;
```
- `is_required`: if false, customer may remove (future); for now all fixed components required
- `customer_selectable_variants`: when populated, customer picks from these; otherwise fixed_variant_id used
- `allowed_sizes` / `allowed_colors`: filter for customer-selectable variants

### 1.3 Customizable Bundle — New Tables

```sql
-- Selection groups (Top, Pants, Hijab, Accessories...)
CREATE TABLE product_bundle_groups (
  id text PRIMARY KEY,
  company_id text NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bundle_id text NOT NULL REFERENCES product_bundles(id) ON DELETE CASCADE,
  name text NOT NULL,           -- EN title
  name_ar text NOT NULL DEFAULT '',  -- AR title
  is_required boolean NOT NULL DEFAULT true,
  min_selections integer NOT NULL DEFAULT 1,
  max_selections integer NOT NULL DEFAULT 1,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_bundle_groups_company_bundle_unique UNIQUE (company_id, bundle_id, id)
);

-- Products allowed in each group
CREATE TABLE product_bundle_group_items (
  id text PRIMARY KEY,
  company_id text NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  group_id text NOT NULL REFERENCES product_bundle_groups(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  variant_id text DEFAULT '',           -- if fixed variant for this choice
  quantity integer NOT NULL DEFAULT 1,
  min_quantity integer NOT NULL DEFAULT 1,
  max_quantity integer NOT NULL DEFAULT 99,
  allowed_variants text[],              -- variant IDs customer may select
  allowed_sizes text[],
  allowed_colors text[],
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_bundle_group_items_company_group_product_unique UNIQUE (company_id, group_id, product_id, variant_id)
);
```

### 1.4 Indexes & RLS
- All tables: `company_id` indexes + RLS policy `company_id = current_setting('app.current_company_id')`
- Groups: index on `(company_id, bundle_id)`
- Group items: index on `(company_id, group_id)`

---

## 2. Pricing Design

### 2.1 Fixed Bundle
- Same as current: sum of component prices (with variant adjustments)
- Pricing modes: `auto_sum`, `percent_discount`, `fixed_discount`, `fixed_price`
- `basePrice = Σ (selectedVariantPrice × quantity)`
- `finalPrice = applyPricingMode(basePrice)`

### 2.2 Customizable Bundle
- `basePrice = Σ (selectedChoicePrice × quantity)` across all groups
- Same pricing modes apply
- **Server computes:** client sends selection → server validates → server prices

### 2.3 Discount Stacking (Proposed)
| Layer | Applies To | Behavior |
|-------|------------|----------|
| Product sale price | Component unit price | ✅ Included in basePrice |
| Bundle discount (percent/fixed) | Bundle basePrice | ✅ Applied to bundle subtotal |
| Coupon | Order subtotal (after bundle discount) | ✅ Standard coupon logic |
| EB Points | Order payable subtotal | ✅ Standard points logic |
| Automatic discounts | **NOT** to bundle lines | ❌ Bundle is atomic unit |

**Rule:** Bundle = single line item. Coupons/points apply at order level. No double-dipping on component-level automatic discounts.

---

## 3. Inventory / Availability

### 3.1 Fixed Bundle
- Available IFF all required components available (product active, variant visible)
- If `customer_selectable_variants`: at least one allowed variant must be visible
- **No stock reservation** (consistent with current)

### 3.2 Customizable Bundle
- Group available IFF ≥ `min_selections` choices have at least one visible variant
- Bundle available IFF all required groups available
- Out-of-stock choice → hidden from selection
- If remaining visible choices < `min_selections` → group unavailable → bundle unavailable

---

## 4. Cart Representation

### 4.1 Current Cart Schema (cartRepository)
```javascript
items: [{
  productId, variantId, quantity, price, lineTotal,
  bundleId, bundleSlug, bundleName,  // for bundles
  // NEW for customizable:
  bundleType: 'fixed' | 'customizable',
  bundleSelections: {                 // only for customizable
    groupId: { productId, variantId, quantity }
  }
}]
```

### 4.2 Bundle Instance ID
- Generate `bundleInstanceId` (UUID) when added to cart
- Allows multiple configurations of same bundle in cart
- Stored in cart item + passed to order

---

## 5. Order Snapshot (Immutable)

### 5.1 Order Line Fields (extend existing)
```javascript
{
  bundleId, bundleSlug, bundleName, bundleType,
  bundleSubtotal, bundleSavings,
  bundleComponents: [{          // fixed: all components
    productId, productName, slug, variantId, size, colorName,
    quantity, unitPrice, lineTotal
  }],
  bundleSelections: {           // customizable: chosen per group
    groupId: {
      groupName, groupNameAr,
      productId, productName, variantId, size, colorName,
      quantity, unitPrice, lineTotal
    }
  },
  // Discount allocation (for refunds/invoices)
  bundleDiscountAllocation: {
    componentId: allocatedDiscountAmount
  }
}
```

### 5.2 Discount Allocation Algorithm
```
For each component in bundle:
  componentRatio = componentLineTotal / bundleSubtotal
  allocatedDiscount = round(bundleTotalDiscount × componentRatio)
Adjust last component so Σ allocatedDiscount = bundleTotalDiscount
```
- Uses `roundMoney` (2 decimal) from retailPricing.js
- Stored in order for partial refund / invoice accuracy

---

## 6. CPanel Upgrade Design

### 6.1 List Page (`AdminProductBundlesPage.jsx`)
- Add **Type** column: "Fixed" / "مجموعة ثابتة" | "Customizable" / "مجموعة قابلة للتخصيص"
- Add type filter dropdown
- Keep existing: name, slug, pricing, final price, savings, status, actions

### 6.2 Create/Edit Form — Common Fields
| Field | Notes |
|-------|-------|
| Name (EN) | Required |
| Name (AR) | Required (new — currently `nameAr` in form only) |
| Slug | Required, unique |
| Description | Optional, localized later |
| Image | Media picker (reuse existing media library if available) |
| **Bundle Type** | Radio: Fixed / Customizable |
| Status | Draft / Published / Inactive / Archived (map from isActive + new fields) |
| Display Order | Integer for listing sort |
| Pricing Mode | Keep 4 modes |
| Discount Value / Fixed Price | Conditional |

### 6.3 Fixed Bundle — Component Editor (Extend Current)
Current columns: Product | Variant | Quantity | Remove
**Add columns:**
- Fixed Variant (if customer cannot change)
- Customer Selectable Variants (multi-select from product variants)
- Allowed Sizes (filter)
- Allowed Colors (filter)
- Required checkbox (default true)

### 6.4 Customizable Bundle — Group Editor (Replace Component Editor)
When type = Customizable:
```
+ Add Group
  Group: [Title EN] [Title AR] [Required ☑] [Min] [Max] [Sort]
  + Add Product to Group
    Product | Variant (optional) | Qty | Min Qty | Max Qty | Allowed Variants | Allowed Sizes | Allowed Colors
```
- Drag-drop reorder groups & products (later)
- Validation: required groups must have min_selections ≥ 1

### 6.5 Status Migration
| Current | New |
|---------|-----|
| `isActive: true` | `status: 'published'` |
| `isActive: false` | `status: 'inactive'` |
| (new) | `status: 'draft'` — not visible on storefront |
| (new) | `status: 'archived'` — hidden from admin list by default |

---

## 7. Storefront Design (CPanel + velvet-front-end)

### 7.1 Routes (CPanel public)
| Route | Page | Type |
|-------|------|------|
| `/bundles` | `BundlesPage` | List (add type badge) |
| `/bundles/:slug` | `BundleDetailsPage` | Fixed detail |
| `/bundles/:slug/configure` | **NEW** `BundleConfigurePage` | Customizable selection |

### 7.2 Listing Page
- Grid of cards
- Badge: "Fixed Bundle" / "Customizable Bundle" (localized)
- Show: image, name, type, final price, strikethrough subtotal, savings
- CTA: "View Bundle" / "Configure Bundle"

### 7.3 Fixed Bundle Detail
- Current `BundleDetailsPage` + variant selectors where `customer_selectable_variants` set
- "Add Bundle to Cart" → POST to cart with bundleId + variant selections

### 7.4 Customizable Bundle Configure
- Stepper or accordion per group
- Each group: shows allowed products as cards
- Customer selects product + variant + quantity per choice
- Live price update (fetch from `/api/bundles/:id/price` with selections)
- Validation: min/max per group, required groups complete
- "Add to Cart" enabled only when all required groups valid

### 7.5 Localization & RTL
- All labels from `useI18n()` / `copy` object
- AR/EN names from bundle fields
- RTL layout via `dir={locale === 'ar' ? 'rtl' : 'ltr'}`

---

## 8. Security Validation (Server-Side)

**Every bundle operation validates:**
1. Bundle exists, published, correct company
2. Type matches expected structure
3. **Fixed:** All required components present, quantities match, variants allowed
4. **Customizable:** All required groups meet min/max, selections from allowed products/variants
5. All products belong to same company (tenant isolation)
6. Current live prices used (never trust client)
7. Discount computed server-side
8. Final total ≥ 0
9. Availability re-checked at order time

**Reject:**
- Injected products not in bundle
- Removed required components
- Quantities outside min/max
- Variants not in allowed list
- Cross-tenant product IDs
- Tampered prices/discounts

---

## 9. Returns / Refunds Design

### 9.1 Full Cancellation
- Existing order status flow handles
- Loyalty points reversed
- **No inventory restoration** (stock not deducted)

### 9.2 Partial Refund (Future)
- Requires discount allocation (stored in order)
- Refund amount = component line total - allocated discount
- Inventory: not applicable

### 9.3 Returns (Future)
- Component-level return tracking needed
- Restore stock per variant
- Bundle discount allocation preserved

---

## 10. Tenant Isolation

- All new tables: `company_id` FK + RLS
- API routes: `req.companyId` scoped repositories
- Validation: product IDs must resolve within `companyId`
- No cross-tenant references possible

---

## 11. Media Library Integration

**Current:** Manual `imageUrl` text input
**Platform check:** `websiteMedia` table + `websiteMediaRepository` exists
**Plan:**
- Add media picker to bundle form (reuse `websiteMedia` upload/selection)
- Store `imageUrl` as selected media URL
- Fallback to manual URL for external images

---

## 12. Implementation Phases

| Phase | Scope | Deliverable |
|-------|-------|-------------|
| **Phase 1** | Audit complete | `spec.md`, `plan.md`, `tasks.md`, `acceptance-checklist.md` |
| **Phase 2a** | DB migration + API core | Migration 037b, schema.js, bundlePricing.js, adminBundles.js, publicBundles.js |
| **Phase 2b** | CPanel UI | AdminProductBundlesPage dual-mode form |
| **Phase 2c** | Storefront (CPanel) | BundleDetailsPage fixed + BundleConfigurePage customizable |
| **Phase 2d** | Cart + Orders | Cart bundleInstanceId, order snapshot with allocations |
| **Phase 2e** | velvet-front-end | Public bundle pages, AR/EN, RTL, mobile |
| **Phase 3** | Testing | 35 test cases from checklist |

---

## 13. Open Business Decisions (Need Confirmation)

| Decision | Options | Recommendation |
|----------|---------|----------------|
| Discount stacking: coupon on bundle? | Yes / No | Yes — bundle = line item, coupon at order level |
| Discount stacking: auto-discounts on bundle components? | Yes / No | No — bundle is atomic |
| Partial refund of bundle? | All-or-nothing / Per-component | Per-component with allocation (store allocation in order) |
| Bundle inventory reservation? | Yes / No | No — wait for product stock deduction |
| Customizable: allow customer to add extra quantity beyond max? | Yes / No | No — enforce max |
| Customizable: price per choice or per group? | Per choice (sum) | Per choice — transparent |

---

## 14. Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| Breaking existing bundle orders | High | Additive migration, snapshot preservation tested |
| Pricing discrepancy client vs server | High | All pricing server-authoritative; tests for tampering |
| Customizable bundle validation complexity | Medium | Central validation function; comprehensive tests |
| Cart/order schema migration | Medium | New fields optional; old orders read without new fields |
| RTL/AR localization gaps | Medium | Use existing i18n system; audit all new strings |
| Performance: pricing on large customizable bundles | Low | Max 50 items, groups ≤ 10; pricing O(n) |

---

## 15. Success Criteria

- [ ] All 35 existing tests pass
- [ ] 35 new tests pass (acceptance-checklist.md)
- [ ] Legacy bundle edit/create works unchanged
- [ ] Fixed bundle with variant selection works
- [ ] Customizable bundle with 4 groups works
- [ ] Dynamic pricing updates on selection
- [ ] Order snapshot immutable after bundle edit
- [ ] Tenant isolation verified
- [ ] AR/EN/RTL verified on storefront
- [ ] Mobile/desktop responsive