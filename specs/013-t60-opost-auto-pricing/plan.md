# Plan — Velvet automatic Opost checkout recovery

1. Preserve the stale uncommitted Velvet T60 worktree. Do not commit it.
2. Rebase the storefront recovery onto fetched `origin/main` `abf1e23`.
3. Add a thin Opost delivery client that calls the platform endpoints and never invents fees. Quote items match the current order payload, including `{ bundleId, quantity }`.
4. Keep Manual zone checkout, CountrySelect, phone validation, bundle links, and signature-based `Idempotency-Key` rotation on the current `origin/main` checkout.
5. When `/api/delivery/mode` is `opost`, load cities/areas, quote after destination and cart inputs, and display the server customer charge.
6. Post `provider_city_id`, `provider_area_id`, and `quoteDigest`. Requote on stale quotes.
7. Do not add a storefront coupon field. Verify coupon pricing through the existing platform contract.
8. Verify with the current Velvet suite, production build, and Playwright against the actual recovered Velvet app, updated platform API, disposable PostgreSQL, and mocked Opost.
