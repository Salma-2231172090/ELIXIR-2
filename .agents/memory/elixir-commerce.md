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

Account creation must remain optional at checkout. Do not change the orders schema, order-creation function, or RLS policies for guest checkout until the proposed database and security changes have been presented and explicitly approved. An order ID alone must never authorize guests to view personal order details.

**Why:** The user requested a read-only review before guest checkout work and explicitly required identity verification that does not rely on the order number.

**How to apply:** Treat guest checkout as a separate approved design and database change. Keep the existing account-based order flow intact until approval, and do not introduce real payments as part of the guest flow.

Guest verification emails must remain disabled until the ELIXIR domain is verified in Resend; never use Gmail or sandbox sender domains for guest verification emails. In development, guest orders target the isolated test Supabase project while production remains untouched until explicit rollout approval.

**Why:** The user explicitly chose to wait for ELIXIR domain verification before sending guest emails and requested isolated testing in a separate Supabase project.

**How to apply:** Keep email dispatch fail-closed unless a verified custom-domain sender is configured. When calling Supabase REST/Auth with a modern `sb_secret_...` key, pass it in the `apikey` header without `Authorization: Bearer` (only legacy `eyJ...` service-role JWTs use `Authorization: Bearer`).
