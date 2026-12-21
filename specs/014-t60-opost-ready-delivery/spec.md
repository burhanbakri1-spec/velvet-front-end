# 014 — Velvet Opost checkout city derivation

Status: READY FOR REVIEW
Base: `origin/main` @ `65ff327a520dd71a1765430448dc92426f1a7682`

In Opost checkout, city and area come from the selected provider destination. The redundant free-text city field is removed in Opost mode only. Detailed address, Manual Delivery city, phone validation, country selector, bundles, variants, translations, and order idempotency stay unchanged.

Checkout still creates a Velvet order only. It does not register an Opost shipment.
