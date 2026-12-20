/**
 * Recovered Velvet storefront E2E for T60 automatic Opost pricing.
 * Isolated PostgreSQL, mocked Opost, local platform API, current Velvet origin/main.
 * Never contacts live Staging, Production, or real Opost.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const velvetRoot = path.resolve(here, "../../..");
const platformRoot = path.resolve(
  process.env.T60_PLATFORM_ROOT
    || "C:/Users/jamal2000/Documents/EP_Chemical/eb-chemical-platform/.worktrees/t60-opost-auto-pricing",
);
const evidenceDir = path.join(here, "playwright-screenshots");
fs.mkdirSync(evidenceDir, { recursive: true });
for (const file of fs.readdirSync(evidenceDir)) {
  if (file.endsWith(".png")) fs.unlinkSync(path.join(evidenceDir, file));
}

const { chromium } = createRequire(path.join(velvetRoot, "package.json"))("playwright");
const pg = createRequire(path.join(platformRoot, "api/package.json"))("pg");
const { startMockOpost } = await import(pathToFileURL(path.join(platformRoot, "api/test/helpers/mockOpost.js")).href);

const results = {
  startedAt: new Date().toISOString(),
  mockProvider: true,
  liveOpost: false,
  velvetRoot,
  platformRoot,
  database: null,
  steps: [],
  screenshots: [],
  assertions: 0,
};
const check = (cond, message) => { results.assertions += 1; assert.ok(cond, message); };
const eq = (a, b, message) => { results.assertions += 1; assert.equal(a, b, message); };

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.steps.push({ name, ok: true, ms: Date.now() - started });
    console.log(`  ok  ${name}`);
  } catch (error) {
    results.steps.push({ name, ok: false, ms: Date.now() - started, error: String(error?.message || error).slice(0, 1200) });
    console.log(`  FAIL ${name}\n       ${String(error?.message || error).slice(0, 1200)}`);
    throw error;
  }
}

function disposableUrl(value) {
  const url = new URL(value);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname) || !/^t60_pricing_/.test(database)) {
    throw new Error(`Refusing non-disposable database URL: ${value}`);
  }
  return value;
}

const dbUrl = disposableUrl(process.env.T60_PRICING_DATABASE_URL || "postgresql://t60p@127.0.0.1:55435/t60_pricing_staging");
const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
const identity = (await db.query("select current_database() as db, inet_server_port() as port")).rows[0];
assert.match(identity.db, /^t60_pricing_/);
results.database = { db: identity.db, port: Number(identity.port) };
console.log(`Disposable PG: ${identity.db} on port ${identity.port}`);

const mock = await startMockOpost();
mock.state.shippingFees = 25;
mock.state.cities = [{ id: 5, name: "Ramallah" }];
mock.state.areas = [
  { id: 34, name: "Al-Masyoun", city_id: 5 },
  { id: 35, name: "Al-Tireh", city_id: 5 },
];

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "t60-velvet-recovery-store-"));
const now = new Date().toISOString();
const companyA = "t60-velvet";
const siteId = "t60-velvet-storefront";
const UI_PORT = Number(process.env.T60_VELVET_E2E_PORT || 5224);
const storefrontOrigin = `http://127.0.0.1:${UI_PORT}`;

const product = (id, price, variants) => ({
  id,
  slug: id,
  sku: id.toUpperCase(),
  name: { en: id.replace(/-/g, " "), ar: id },
  company_id: companyA,
  brandId: "t60-brand",
  categoryId: "t60-main",
  mainCategoryId: "t60-main",
  subcategoryId: "t60-sub",
  isActive: true,
  visible: true,
  price,
  stockQty: 50,
  variants,
  createdAt: now,
  updatedAt: now,
});

fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify({
  version: 2,
  companies: [{
    id: companyA,
    slug: companyA,
    name: "T60 Velvet",
    status: "active",
    domain: "t60-velvet.test",
    _domainId: "dom-velvet",
    settings: {
      productBundlesEnabled: true,
      language: "en",
      currency: "ILS",
      websiteConnection: {
        storefrontBaseUrl: storefrontOrigin,
        siteId,
        defaultLocale: "en",
        supportedLocales: ["en", "ar"],
        connectionStatus: "connected",
      },
    },
  }],
  domains: [{ id: "dom-velvet", company_id: companyA, domain: "t60-velvet.test", is_primary: true, is_active: true, is_verified: true, created_at: now, updated_at: now }],
  brands: [{ id: "t60-brand", slug: "t60-brand", name: { en: "T60 Brand", ar: "علامة" }, company_id: companyA, isActive: true }],
  categories: [
    { id: "t60-main", slug: "t60-main", name: { en: "Main", ar: "رئيسي" }, parentId: null, brandId: "t60-brand", company_id: companyA, isActive: true },
    { id: "t60-sub", slug: "t60-sub", name: { en: "Sub", ar: "فرعي" }, parentId: "t60-main", brandId: "t60-brand", company_id: companyA, isActive: true },
  ],
  products: [
    product("serum-300", 300, [{ id: "serum-300-std", size: "Standard", price: 300, stock: 50, stockQty: 50 }]),
    product("serum-500", 500, [{ id: "serum-500-std", size: "Standard", price: 500, stock: 50, stockQty: 50 }]),
    product("tee-300", 300, [
      { id: "tee-300-m", size: "M", price: 300, stock: 40, stockQty: 40 },
      { id: "tee-300-l", size: "L", price: 300, stock: 40, stockQty: 40 },
    ]),
    product("serum-150", 150, [{ id: "serum-150-std", size: "Standard", price: 150, stock: 40, stockQty: 40 }]),
  ],
  productBundles: [{
    id: "bundle-duo",
    slug: "bundle-duo",
    name: "Velvet Duo",
    nameAr: "ثنائي فلفت",
    type: "fixed",
    pricingMode: "fixed_price",
    fixedPrice: 300,
    status: "published",
    isActive: true,
    brandId: "t60-brand",
    company_id: companyA,
    createdAt: now,
    updatedAt: now,
  }],
  productBundleItems: [
    { id: "bi-tee", bundleId: "bundle-duo", productId: "tee-300", variantId: "tee-300-m", quantity: 1, company_id: companyA },
    { id: "bi-serum", bundleId: "bundle-duo", productId: "serum-150", variantId: "serum-150-std", quantity: 1, company_id: companyA },
  ],
  coupons: [{
    id: "coupon-save50",
    company_id: companyA,
    code: "SAVE50",
    name: "Save 50",
    discountType: "fixed",
    discountValue: 50,
    usedCount: 0,
    isActive: true,
  }],
  deliveryZones: [{ id: "zone-a-ramallah", company_id: companyA, city_key: "ramallah", city_name: "Ramallah", region: "West Bank", delivery_price: 18, currency: "ILS", enabled: true, display_order: 1 }],
  orders: [],
  automaticDiscounts: [],
}), "utf8");

Object.assign(process.env, {
  NODE_ENV: "test",
  DATA_STORE_DIR: dataDir,
  DATABASE_URL: "",
  POSTGRES_URL: "",
  JWT_SECRET: "t60-velvet-jwt-secret-for-local-tests-only",
  SHIPPING_ENCRYPTION_KEY: "t60-velvet-shipping-key-for-local-tests-only",
  OPOST_BASE_URL: mock.baseUrl,
  OPOST_TIMEOUT_MS: "4000",
  ALLOW_LOCAL_CATALOG_STORAGE: "true",
  ZOHO_WORKER_ENABLED: "false",
});
delete process.env.OPOST_DECLARED_GOODS_ADJUSTMENT_CONFIRMED;
delete process.env.OPOST_REPLACEMENT_CONFIRMED;
delete process.env.OPOST_RETURN_CONFIRMED;

const { app } = await import(pathToFileURL(path.join(platformRoot, "api/src/server.js")).href);
process.env.DATABASE_URL = dbUrl;
process.env.POSTGRES_URL = dbUrl;

const { ensureIntegration, updateCredentials, updateSettings } = await import(pathToFileURL(path.join(platformRoot, "api/src/shipping/settingsService.js")).href);
const { setCheckoutDeliveryMode } = await import(pathToFileURL(path.join(platformRoot, "api/src/shipping/deliveryModeService.js")).href);
const { upsertAreaAvailability } = await import(pathToFileURL(path.join(platformRoot, "api/src/shipping/areaAvailabilityService.js")).href);

async function applySql(filePath) {
  await db.query(fs.readFileSync(filePath, "utf8"));
}

await db.query("drop schema if exists public cascade; create schema public;");
await applySql(path.join(platformRoot, "api/test/helpers/persistence-test-schema.sql"));
await applySql(path.join(platformRoot, "api/test/helpers/t60-pricing-auth-schema.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/012_company_cpanel_modules.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/024_product_relations.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/025_automatic_discounts_and_coupons.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/040_product_display_priority.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/060_bundle_checkout_idempotency.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/062_opost_shipping.sql"));
await applySql(path.join(platformRoot, "api/supabase/migrations/064_opost_delivery_modes.sql"));
await db.query(`
  create table if not exists public.company_brands (
    id text primary key,
    company_id text not null references public.companies(id),
    slug text not null,
    name text not null,
    logo_url text,
    hero_video text,
    hero_poster text,
    header_image text,
    menu_image text,
    country text,
    sort_order integer not null default 0,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (company_id, slug),
    unique (company_id, id)
  );
  create table if not exists public.company_categories (
    id text primary key,
    company_id text not null references public.companies(id),
    slug text not null,
    name jsonb not null,
    description jsonb,
    parent_id text,
    brand_id text,
    image_url text,
    hero_video text,
    sort_order integer not null default 0,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (company_id, slug),
    unique (company_id, id)
  );
  alter table public.products add column if not exists brand_id text;
  alter table public.products add column if not exists category_id text;
  alter table public.products add column if not exists usage_video text;
  alter table public.products add column if not exists usage_video_poster text;
  create table if not exists public.product_variants (
    id text primary key,
    company_id text references public.companies(id),
    product_id text not null references public.products(id) on delete cascade,
    color_name text not null default 'Default',
    color_value text not null default '',
    size text not null default '',
    price numeric not null default 0,
    stock numeric not null default 0,
    image_url text not null default '',
    sort_order integer not null default 0,
    data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
`);
await db.query(
  `insert into public.companies (id, slug, name, status, is_default)
   values ($1,$1,$2,'active',false) on conflict (id) do nothing`,
  [companyA, "T60 Velvet"],
);
await db.query(
  `insert into public.company_brands (id, company_id, slug, name, is_active)
   values ('t60-brand',$1,'t60-brand','T60 Brand',true)
   on conflict (id) do nothing`,
  [companyA],
);
await db.query(
  `insert into public.company_categories (id, company_id, slug, name, parent_id, brand_id, is_active)
   values
    ('t60-main',$1,'t60-main','{"en":"Main","ar":"رئيسي"}'::jsonb,null,'t60-brand',true),
    ('t60-sub',$1,'t60-sub','{"en":"Sub","ar":"فرعي"}'::jsonb,'t60-main','t60-brand',true)
   on conflict (id) do nothing`,
  [companyA],
);
for (const entry of [
  { id: "serum-300", price: 300, variants: [{ id: "serum-300-std", size: "Standard", price: 300, stock: 50 }] },
  { id: "serum-500", price: 500, variants: [{ id: "serum-500-std", size: "Standard", price: 500, stock: 50 }] },
  { id: "tee-300", price: 300, variants: [{ id: "tee-300-m", size: "M", price: 300, stock: 40 }, { id: "tee-300-l", size: "L", price: 300, stock: 40 }] },
  { id: "serum-150", price: 150, variants: [{ id: "serum-150-std", size: "Standard", price: 150, stock: 40 }] },
]) {
  const data = {
    id: entry.id,
    slug: entry.id,
    sku: entry.id.toUpperCase(),
    name: { en: entry.id.replace(/-/g, " "), ar: entry.id },
    company_id: companyA,
    brandId: "t60-brand",
    categoryId: "t60-sub",
    mainCategoryId: "t60-main",
    subcategoryId: "t60-sub",
    isActive: true,
    visible: true,
    price: entry.price,
    stockQty: 50,
    variants: entry.variants,
  };
  await db.query(
    `insert into public.products
      (id, company_id, slug, name, name_ar, brand_id, category_id, price, stock_qty, is_active, data)
     values ($1,$2,$1,$3,$4,'t60-brand','t60-sub',$5,50,true,$6::jsonb)
     on conflict (id) do nothing`,
    [entry.id, companyA, data.name.en, data.name.ar, entry.price, JSON.stringify(data)],
  );
  for (const [index, variant] of entry.variants.entries()) {
    await db.query(
      `insert into public.product_variants
        (id, company_id, product_id, color_name, size, price, stock, sort_order, data)
       values ($1,$2,$3,'Default',$4,$5,$6,$7,$8::jsonb)
       on conflict (id) do nothing`,
      [variant.id, companyA, entry.id, variant.size, variant.price, variant.stock, index, JSON.stringify(variant)],
    );
  }
}
await db.query(
  `insert into public.company_cpanel_modules (company_id, module_key, enabled, sort_order)
   select $1, module_key, true, sort_order
   from public.cpanel_module_definitions where active = true
   on conflict (company_id, module_key) do update set enabled = true`,
  [companyA],
);
await db.query(
  `insert into public.coupons (id, company_id, code, name, discount_type, discount_value, used_count, is_active)
   values ('coupon-save50',$1,'SAVE50','Save 50','fixed',50,0,true)
   on conflict (id) do nothing`,
  [companyA],
);
await ensureIntegration(companyA, "tester");
await updateCredentials(companyA, "staging", { apiKey: "key-a", apiSecret: "secret-a", webhookSecret: "whsec-a" }, "tester");
await updateSettings(companyA, { enabled: true, businessId: 12, businessName: "Main store" }, "tester");
await db.query(
  `insert into public.shipping_provider_reference
    (company_id, provider, environment, kind, provider_id, name, parent_id, raw)
   values
    ($1,'opost','staging','city',5,'Ramallah',null,'{}'),
    ($1,'opost','staging','area',34,'Al-Masyoun',5,'{}'),
    ($1,'opost','staging','area',35,'Al-Tireh',5,'{}')
   on conflict do nothing`,
  [companyA],
);
await upsertAreaAvailability(companyA, 34, { enabled: true }, "tester");
await setCheckoutDeliveryMode(companyA, "opost", "tester");

const apiServer = app.listen(0, "127.0.0.1");
await new Promise((resolve) => apiServer.once("listening", resolve));
const apiOrigin = `http://127.0.0.1:${apiServer.address().port}`;

async function api(pathname, { method = "GET", body, headers = {} } = {}) {
  const response = await fetch(`${apiOrigin}/api${pathname}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Company-Id": companyA,
      "X-Site-Id": siteId,
      ...headers,
    },
    body: body == null ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

const viteBin = path.join(velvetRoot, "node_modules", "vite", "bin", "vite.js");
const uiBuildDir = fs.mkdtempSync(path.join(os.tmpdir(), "t60-velvet-recovery-ui-"));
const viteEnv = {
  ...process.env,
  VITE_IGROUP_CONTENT_ENABLED: "true",
  VITE_IGROUP_API_URL: apiOrigin,
  VITE_IGROUP_COMPANY_ID: companyA,
  VITE_IGROUP_SITE_ID: siteId,
};
const build = spawnSync(process.execPath, [viteBin, "build", "--outDir", uiBuildDir, "--emptyOutDir"], {
  cwd: velvetRoot,
  env: viteEnv,
  encoding: "utf8",
});
if (build.status !== 0) {
  throw new Error(`Velvet build failed:\n${String(build.stdout).slice(-1200)}\n${String(build.stderr).slice(-1200)}`);
}
const vite = spawn(process.execPath, [viteBin, "preview", "--outDir", uiBuildDir, "--port", String(UI_PORT), "--host", "127.0.0.1", "--strictPort"], {
  cwd: velvetRoot,
  env: viteEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
let viteLog = "";
vite.stdout.on("data", (d) => { viteLog += d; });
vite.stderr.on("data", (d) => { viteLog += d; });
for (let i = 0; i < 120; i += 1) {
  try { if ((await fetch(storefrontOrigin)).ok) break; } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 500));
  if (i === 119) throw new Error(`Velvet preview did not start:\n${viteLog.slice(-800)}`);
}

const cachedChromium = ["1254", "1248", "1208"]
  .map((rev) => path.join(process.env.LOCALAPPDATA || "", "ms-playwright", `chromium-${rev}`, "chrome-win64", "chrome.exe"))
  .find((candidate) => fs.existsSync(candidate));
const browser = await chromium.launch({ headless: true, ...(cachedChromium ? { executablePath: cachedChromium } : {}) });

let shotIndex = 0;
async function shot(page, name) {
  shotIndex += 1;
  const file = `${String(shotIndex).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: path.join(evidenceDir, file), fullPage: true });
  results.screenshots.push(file);
}

async function openPage({ lang = "en", viewport = { width: 1366, height: 900 }, pathName = "/" } = {}) {
  const context = await browser.newContext({ viewport, locale: lang === "ar" ? "ar" : "en-US" });
  const captured = { requests: [], orders: [] };
  await context.addInitScript((locale) => {
    localStorage.setItem("play-language", locale);
  }, lang);
  const page = await context.newPage();
  page.on("request", (request) => {
    const url = request.url();
    if (!url.includes("/api/")) return;
    captured.requests.push({
      url,
      method: request.method(),
      companyId: request.headers()["x-company-id"] || "",
      siteId: request.headers()["x-site-id"] || "",
      idempotencyKey: request.headers()["idempotency-key"] || "",
      body: request.postData() || "",
    });
    if (url.includes("/api/orders") && request.method() === "POST") {
      captured.orders.push({
        idempotencyKey: request.headers()["idempotency-key"] || "",
        body: request.postData() || "",
      });
    }
  });
  await page.goto(`${storefrontOrigin}/${lang}${pathName === "/" ? "" : pathName}`, { waitUntil: "domcontentloaded" });
  return { page, context, captured };
}

async function fillCustomer(page, phone = "598123456") {
  await page.locator("#checkout-name").fill("Sara Ahmad");
  await page.locator("#checkout-phone").fill(phone);
  await page.locator("#checkout-email").fill("sara@example.com");
  await page.locator("#checkout-city").fill("Ramallah");
  await page.locator("#checkout-address").fill("Main Street 3");
}

async function selectOpostDestination(page) {
  await page.getByTestId("checkout-opost-city").waitFor({ timeout: 20000 });
  await page.locator('[data-testid="checkout-opost-city"] option[value="5"]').waitFor({ state: "attached", timeout: 20000 });
  await page.getByTestId("checkout-opost-city").selectOption("5");
  await page.locator('[data-testid="checkout-opost-area"] option[value="34"]').waitFor({ state: "attached", timeout: 20000 });
  await page.getByTestId("checkout-opost-area").selectOption("34");
  await page.getByTestId("checkout-opost-quote").waitFor({ timeout: 20000 });
}

function moneyHas(text, amount) {
  return String(text).includes(String(amount)) || String(text).includes(Number(amount).toFixed(2));
}

async function countOrders() {
  return (await db.query("select id, total, data from public.orders where company_id=$1 order by created_at", [companyA])).rows;
}

async function addProductThroughUi(page, slug, { size } = {}) {
  await page.goto(`${storefrontOrigin}/en/products/${slug}`, { waitUntil: "domcontentloaded" });
  await page.locator(".product-detail-buy__primary").waitFor({ timeout: 20000 });
  if (size) {
    await page.getByRole("button", { name: size, exact: true }).click();
  }
  await page.locator(".product-detail-buy__primary").click();
  await page.goto(`${storefrontOrigin}/en/cart`, { waitUntil: "domcontentloaded" });
  await page.locator(".cart-page").waitFor({ timeout: 15000 });
}

async function checkoutFromCart(page) {
  await page.locator(".cart-page .cart-checkout").click();
  await page.getByTestId("checkout-delivery-mode").waitFor({ timeout: 30000 });
}

try {
  await step("API contract: mode, cities, areas without prices, quote 25, disabled area, coupon quote", async () => {
    const mode = await api("/delivery/mode");
    eq(mode.status, 200, JSON.stringify(mode.payload));
    eq(mode.payload.checkoutMode, "opost");
    const cities = await api("/delivery/opost/cities");
    eq(cities.status, 200);
    check(Array.isArray(cities.payload) && cities.payload.some((city) => Number(city.id) === 5), "city 5 listed");
    const areas = await api("/delivery/opost/areas?cityId=5");
    eq(areas.status, 200);
    check(areas.payload.some((area) => Number(area.id) === 34 && area.deliveryPrice == null && area.pricingMode === "opost_quote"), "enabled area has no manual price");
    check(!areas.payload.some((area) => Number(area.id) === 35), "disabled area hidden");
    const quote = await api("/delivery/opost/quote", {
      method: "POST",
      body: { provider_city_id: 5, provider_area_id: 34, items: [{ productId: "serum-300", variantId: "serum-300-std", quantity: 1 }], paymentMethod: "Cash on delivery" },
    });
    eq(quote.status, 200, JSON.stringify(quote.payload));
    eq(quote.payload.customerDeliveryCharge, 25);
    eq(quote.payload.carrierFee, 25);
    eq(quote.payload.merchandiseSubtotal, 300);
    check(Boolean(quote.payload.quoteDigest), "quoteDigest present");
    const disabled = await api("/delivery/opost/quote", {
      method: "POST",
      body: { provider_city_id: 5, provider_area_id: 35, items: [{ productId: "serum-300", variantId: "serum-300-std", quantity: 1 }] },
    });
    eq(disabled.status, 400);
    eq(disabled.payload.code, "OPOST_AREA_UNAVAILABLE");
    const couponQuote = await api("/delivery/opost/quote", {
      method: "POST",
      body: {
        provider_city_id: 5,
        provider_area_id: 34,
        items: [{ productId: "serum-500", variantId: "serum-500-std", quantity: 1 }],
        couponCode: "SAVE50",
        paymentMethod: "Cash on delivery",
      },
    });
    eq(couponQuote.status, 200, JSON.stringify(couponQuote.payload));
    eq(couponQuote.payload.merchandiseSubtotal, 450);
    eq(couponQuote.payload.customerDeliveryCharge, 25);
    eq(couponQuote.payload.carrierFee, 25);
    eq(couponQuote.payload.freeDelivery, false);
  });

  await step("Bundle catalog and details routes remain available", async () => {
    const listed = await api("/bundles?includeUnavailable=1");
    eq(listed.status, 200, JSON.stringify(listed.payload));
    check(Array.isArray(listed.payload) && listed.payload.some((bundle) => bundle.slug === "bundle-duo" && bundle.purchasable === true), JSON.stringify(listed.payload));
    const { page, context } = await openPage({ pathName: "/bundles" });
    await page.getByTestId("bundle-card").waitFor({ timeout: 20000 });
    eq(await page.locator('[data-testid="bundle-card"][data-bundle-slug="bundle-duo"]').count(), 1);
    await shot(page, "en-desktop-bundles");
    await page.goto(`${storefrontOrigin}/en/bundles/bundle-duo`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("bundle-title").waitFor({ timeout: 20000 });
    eq(await page.getByTestId("bundle-add").isDisabled(), false);
    await shot(page, "en-desktop-bundle-details");
    await context.close();
  });

  await step("Manual checkout regression 300 + 18 = 318 after UI product add", async () => {
    await setCheckoutDeliveryMode(companyA, "manual", "tester");
    const { page, context, captured } = await openPage();
    await addProductThroughUi(page, "serum-300");
    await checkoutFromCart(page);
    eq(await page.getByTestId("checkout-delivery-mode").getAttribute("data-mode"), "manual");
    await page.locator("#checkout-delivery-area option[value='zone-a-ramallah']").waitFor({ state: "attached", timeout: 20000 });
    await page.locator("#checkout-delivery-area").selectOption("zone-a-ramallah");
    check(moneyHas(await page.getByTestId("checkout-delivery-fee").innerText(), 18), "manual fee 18");
    check(moneyHas(await page.getByTestId("checkout-final-total").innerText(), 318), "manual total 318");
    eq(await page.locator("#checkout-coupon").count(), 0);
    await shot(page, "en-desktop-manual-318");
    await fillCustomer(page);
    await page.getByTestId("checkout-place-order").click();
    await page.locator(".checkout-placed").waitFor({ timeout: 20000 });
    const body = JSON.parse(captured.orders.at(-1).body);
    eq(body.deliveryZoneId, "zone-a-ramallah");
    eq(body.provider_area_id, undefined);
    check(!Object.prototype.hasOwnProperty.call(body, "delivery_price"), "manual payload has no client fee");
    const last = (await countOrders()).at(-1);
    eq(Number(last.total), 318);
    eq(Number(last.data.delivery_price ?? last.data.deliveryPrice), 18);
    await context.close();
    await setCheckoutDeliveryMode(companyA, "opost", "tester");
  });

  await step("Country selector, phone validation, and existing idempotency", async () => {
    const { page, context, captured } = await openPage();
    await addProductThroughUi(page, "serum-300");
    await checkoutFromCart(page);
    await selectOpostDestination(page);
    await page.locator("#checkout-phone-country").click();
    await page.locator("#checkout-phone-country-search").fill("United States");
    await page.locator(".checkout-country-select-option-name", { hasText: "United States" }).first().click();
    check((await page.locator("#checkout-phone-country").innerText()).includes("+1"), "country selector switched to US");
    await fillCustomer(page, "12");
    await page.getByTestId("checkout-place-order").click();
    await page.getByText(/valid phone number/i).waitFor({ timeout: 10000 });
    eq(captured.orders.length, 0);
    await page.locator("#checkout-phone-country").click();
    await page.locator("#checkout-phone-country-search").fill("Palestine");
    await page.locator(".checkout-country-select-option.is-pinned .checkout-country-select-option-name", { hasText: /Palestine|فلسطين/ }).first().click();
    await fillCustomer(page, "598123456");
    const before = (await countOrders()).length;
    await page.getByTestId("checkout-place-order").click();
    await page.locator(".checkout-placed").waitFor({ timeout: 20000 });
    const orderReq = captured.orders.at(-1);
    check(Boolean(orderReq.idempotencyKey), "Idempotency-Key sent");
    const replay = await api("/orders", {
      method: "POST",
      headers: { "Idempotency-Key": orderReq.idempotencyKey },
      body: JSON.parse(orderReq.body),
    });
    check(replay.status === 200 || replay.status === 201, `idempotent replay status ${replay.status}`);
    eq((await countOrders()).length, before + 1);
    await context.close();
  });

  await step("EN desktop Opost: city/area, 300 + 25 = 325, persist order", async () => {
    const before = (await countOrders()).length;
    const { page, context, captured } = await openPage();
    await addProductThroughUi(page, "serum-300");
    await checkoutFromCart(page);
    eq(await page.getByTestId("checkout-delivery-mode").getAttribute("data-mode"), "opost");
    eq(await page.getByTestId("checkout-place-order").isDisabled(), true);
    await selectOpostDestination(page);
    check(!(await page.locator('[data-testid="checkout-opost-area"] option[value="35"]').count()), "disabled area not listed");
    check(moneyHas(await page.getByTestId("checkout-delivery-fee").innerText(), 25), "opost fee 25");
    check(moneyHas(await page.getByTestId("checkout-final-total").innerText(), 325), "opost total 325");
    check(moneyHas(await page.getByTestId("checkout-subtotal").innerText(), 300), "server subtotal 300");
    await shot(page, "en-desktop-opost-325");
    const tenantOk = captured.requests.filter((entry) => /\/api\/delivery|\/api\/orders/.test(entry.url));
    check(tenantOk.every((entry) => entry.companyId === companyA && entry.siteId === siteId), "tenant headers on delivery/order calls");
    await fillCustomer(page);
    await page.getByTestId("checkout-place-order").click();
    await page.locator(".checkout-placed").waitFor({ timeout: 20000 });
    const body = JSON.parse(captured.orders.at(-1).body);
    eq(Number(body.provider_city_id), 5);
    eq(Number(body.provider_area_id), 34);
    check(Boolean(body.quoteDigest), "order sends quoteDigest");
    check(!Object.prototype.hasOwnProperty.call(body, "delivery_price"), "opost payload has no client fee");
    const after = await countOrders();
    eq(after.length, before + 1);
    eq(Number(after.at(-1).total), 325);
    eq(Number(after.at(-1).data.delivery_price ?? after.at(-1).data.deliveryPrice), 25);
    await context.close();
  });

  await step("Free delivery shows customer charge 0 and keeps carrier fee", async () => {
    const quote = await api("/delivery/opost/quote", {
      method: "POST",
      body: { provider_city_id: 5, provider_area_id: 34, items: [{ productId: "serum-500", variantId: "serum-500-std", quantity: 1 }] },
    });
    eq(quote.payload.customerDeliveryCharge, 0);
    eq(quote.payload.carrierFee, 25);
    eq(quote.payload.freeDelivery, true);
    const { page, context } = await openPage();
    await addProductThroughUi(page, "serum-500");
    await checkoutFromCart(page);
    await selectOpostDestination(page);
    const feeText = await page.getByTestId("checkout-delivery-fee").innerText();
    check(/free|مجاني/i.test(feeText) || moneyHas(feeText, 0), `free delivery copy ${feeText}`);
    check(moneyHas(await page.getByTestId("checkout-final-total").innerText(), 500), "free delivery total 500");
    await shot(page, "en-desktop-free-delivery");
    await fillCustomer(page);
    await page.getByTestId("checkout-place-order").click();
    await page.locator(".checkout-placed").waitFor({ timeout: 20000 });
    const last = (await countOrders()).at(-1);
    eq(Number(last.data.delivery_price ?? last.data.deliveryPrice), 0);
    eq(Number(last.total), 500);
    await context.close();
  });

  await step("Cart quantity requote after checkout", async () => {
    const { page, context } = await openPage();
    await addProductThroughUi(page, "serum-300");
    await checkoutFromCart(page);
    await selectOpostDestination(page);
    check(moneyHas(await page.getByTestId("checkout-final-total").innerText(), 325), "initial 325");
    await page.locator(".checkout-breadcrumb a").click();
    await page.locator(".cart-page").waitFor({ timeout: 15000 });
    await page.locator(".cart-page .quantity-control--cart button[aria-label^='Increase']").click();
    await checkoutFromCart(page);
    await selectOpostDestination(page);
    const feeAfterCart = await page.getByTestId("checkout-delivery-fee").innerText();
    check(/free|مجاني/i.test(feeAfterCart) || moneyHas(feeAfterCart, 0), `cart requote free ${feeAfterCart}`);
    check(moneyHas(await page.getByTestId("checkout-final-total").innerText(), 600), "cart qty 2 total 600");
    await context.close();
  });

  await step("Provider failure and stale quote block invalid checkout", async () => {
    mock.state.failCalculate = true;
    const failed = await openPage();
    await addProductThroughUi(failed.page, "serum-300");
    await checkoutFromCart(failed.page);
    await failed.page.getByTestId("checkout-opost-city").selectOption("5");
    await failed.page.locator('[data-testid="checkout-opost-area"] option[value="34"]').waitFor({ state: "attached", timeout: 20000 });
    await failed.page.getByTestId("checkout-opost-area").selectOption("34");
    await failed.page.getByTestId("checkout-opost-quote-error").waitFor({ timeout: 20000 });
    const feeText = await failed.page.getByTestId("checkout-delivery-fee").innerText();
    check(!/free|مجاني/i.test(feeText), `failure is not free delivery: ${feeText}`);
    eq(await failed.page.getByTestId("checkout-place-order").isDisabled(), true);
    await shot(failed.page, "en-desktop-quote-failure");
    await failed.context.close();
    mock.state.failCalculate = false;

    const stale = await openPage();
    await addProductThroughUi(stale.page, "serum-300");
    await checkoutFromCart(stale.page);
    await selectOpostDestination(stale.page);
    await fillCustomer(stale.page);
    mock.state.shippingFees = 30;
    await stale.page.getByTestId("checkout-place-order").click();
    await stale.page.getByText(/quote changed|تغير عرض/i).waitFor({ timeout: 20000 });
    eq((await stale.page.locator(".checkout-placed").count()), 0);
    mock.state.shippingFees = 25;
    await stale.context.close();
  });

  await step("Variant and UI bundle checkout persist correctly", async () => {
    const variant = await openPage();
    await addProductThroughUi(variant.page, "tee-300", { size: "L" });
    await checkoutFromCart(variant.page);
    await selectOpostDestination(variant.page);
    check(moneyHas(await variant.page.getByTestId("checkout-final-total").innerText(), 325), "variant total 325");
    await fillCustomer(variant.page);
    await variant.page.getByTestId("checkout-place-order").click();
    await variant.page.locator(".checkout-placed").waitFor({ timeout: 20000 });
    const variantOrder = (await countOrders()).at(-1);
    const variantItems = variantOrder.data.items || [];
    check(variantItems.some((item) => item.productId === "tee-300" && item.variantId === "tee-300-l"), "variant persisted");
    eq(Number(variantOrder.total), 325);
    await variant.context.close();

    const bundleQuote = await api("/delivery/opost/quote", {
      method: "POST",
      body: { provider_city_id: 5, provider_area_id: 34, items: [{ bundleId: "bundle-duo", quantity: 1 }] },
    });
    eq(bundleQuote.status, 200, JSON.stringify(bundleQuote.payload));
    eq(bundleQuote.payload.merchandiseSubtotal, 300);
    const bundle = await openPage({ pathName: "/bundles/bundle-duo" });
    await bundle.page.getByTestId("bundle-add").waitFor({ timeout: 20000 });
    eq(await bundle.page.getByTestId("bundle-add").isDisabled(), false);
    await bundle.page.getByTestId("bundle-add").click();
    await bundle.page.goto(`${storefrontOrigin}/en/cart`, { waitUntil: "domcontentloaded" });
    await bundle.page.locator(".cart-page").waitFor({ timeout: 15000 });
    check((await bundle.page.locator(".cart-item a[href*='/bundles/bundle-duo']").count()) > 0, "cart keeps bundle href");
    await checkoutFromCart(bundle.page);
    await selectOpostDestination(bundle.page);
    check(moneyHas(await bundle.page.getByTestId("checkout-final-total").innerText(), 325), "bundle total 325");
    await fillCustomer(bundle.page);
    await bundle.page.getByTestId("checkout-place-order").click();
    await bundle.page.locator(".checkout-placed").waitFor({ timeout: 20000 });
    const bundleOrder = (await countOrders()).at(-1);
    check((bundleOrder.data.items || []).some((item) => item.bundleId === "bundle-duo"), "bundle persisted");
    eq(Number(bundleOrder.total), 325);
    await shot(bundle.page, "en-desktop-bundle-order");
    await bundle.context.close();
  });

  await step("Coupon order uses the existing API contract without a storefront coupon field", async () => {
    const quote = await api("/delivery/opost/quote", {
      method: "POST",
      body: {
        provider_city_id: 5,
        provider_area_id: 34,
        items: [{ productId: "serum-500", variantId: "serum-500-std", quantity: 1 }],
        couponCode: "SAVE50",
      },
    });
    const created = await api("/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `coupon-${Date.now()}` },
      body: {
        customer: { name: "Sara Ahmad", phone: "0598123456", email: "sara@example.com", city: "Ramallah", address: "Main Street 3" },
        items: [{ productId: "serum-500", variantId: "serum-500-std", quantity: 1 }],
        provider_city_id: 5,
        provider_area_id: 34,
        quoteDigest: quote.payload.quoteDigest,
        couponCode: "SAVE50",
        paymentMethod: "Cash on delivery",
      },
    });
    check(created.status === 200 || created.status === 201, JSON.stringify(created.payload));
    eq(Number(created.payload.total), 475);
    eq(Number(created.payload.delivery_price ?? created.payload.deliveryPrice), 25);
  });

  await step("Arabic desktop and English/Arabic mobile remain usable", async () => {
    const ar = await openPage({ lang: "ar" });
    await ar.page.goto(`${storefrontOrigin}/ar/products/serum-300`, { waitUntil: "domcontentloaded" });
    await ar.page.locator(".product-detail-buy__primary").waitFor({ timeout: 20000 });
    await ar.page.locator(".product-detail-buy__primary").click();
    await ar.page.goto(`${storefrontOrigin}/ar/checkout`, { waitUntil: "domcontentloaded" });
    await ar.page.getByTestId("checkout-delivery-mode").waitFor({ timeout: 30000 });
    await ar.page.waitForFunction(() => document.documentElement.dir === "rtl", null, { timeout: 10000 });
    eq(await ar.page.evaluate(() => document.documentElement.dir), "rtl");
    await selectOpostDestination(ar.page);
    check(moneyHas(await ar.page.getByTestId("checkout-final-total").innerText(), 325), "AR total 325");
    await shot(ar.page, "ar-desktop-checkout");
    await ar.context.close();

    const mobile = await openPage({ lang: "en", viewport: { width: 390, height: 844 } });
    await addProductThroughUi(mobile.page, "serum-300");
    await checkoutFromCart(mobile.page);
    await selectOpostDestination(mobile.page);
    check(moneyHas(await mobile.page.getByTestId("checkout-final-total").innerText(), 325), "mobile total 325");
    await shot(mobile.page, "en-mobile-checkout");
    await mobile.context.close();

    const arMobile = await openPage({ lang: "ar", viewport: { width: 390, height: 844 } });
    await arMobile.page.goto(`${storefrontOrigin}/ar/products/serum-300`, { waitUntil: "domcontentloaded" });
    await arMobile.page.locator(".product-detail-buy__primary").waitFor({ timeout: 20000 });
    await arMobile.page.locator(".product-detail-buy__primary").click();
    await arMobile.page.goto(`${storefrontOrigin}/ar/checkout`, { waitUntil: "domcontentloaded" });
    await arMobile.page.getByTestId("checkout-delivery-mode").waitFor({ timeout: 30000 });
    await arMobile.page.waitForFunction(() => document.documentElement.dir === "rtl", null, { timeout: 10000 });
    await selectOpostDestination(arMobile.page);
    await shot(arMobile.page, "ar-mobile-checkout");
    await arMobile.context.close();
  });
} catch (error) {
  results.ok = false;
  results.error = String(error?.message || error).slice(0, 1200);
  throw error;
} finally {
  results.finishedAt = new Date().toISOString();
  results.ok = results.ok !== false && results.steps.length > 0 && results.steps.every((entry) => entry.ok);
  fs.writeFileSync(path.join(here, "playwright-results.json"), JSON.stringify(results, null, 2));
  await browser?.close().catch(() => {});
  vite?.kill();
  apiServer.close();
  await mock.close();
  await db.end();
}

if (!results.ok) process.exit(1);
console.log(`Velvet Playwright Opost recovery passed: ${results.assertions} assertions, ${results.screenshots.length} screenshots`);
