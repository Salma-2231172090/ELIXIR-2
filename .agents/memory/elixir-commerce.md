---
name: Elixir commerce approvals
description: Approved catalog, inventory, and currency requirements for the live Elixir storefront.
---

The user approved the six-product catalog and KWD prices. The current ELIXIR app reads products from Supabase `public.products`; preserve the existing rows and their currency unless the user approves a catalog change.

**Why:** The user approved moving the storefront to Supabase without changing the existing product data.

**How to apply:** Keep prices in KWD and verify the current Supabase catalog before changing values. Do not infer available stock from the cart's per-product quantity limit.

The current Supabase storefront records demo orders only. The local shopping bag is not a payment or inventory system; no card is charged and stock is not reduced. Shopify integration files remain in the project but are not used by the current storefront flow.

**Why:** The user approved Supabase products and demo orders while keeping existing Shopify files and excluding real payments from this implementation.

**How to apply:** Keep the new catalog, cart, account, and demo-order flow on Supabase. Do not remove the legacy Shopify files or introduce live payment or inventory behavior without explicit approval and a verified KWD-capable provider.
