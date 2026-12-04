---
name: Elixir commerce approvals
description: Approved catalog, inventory, and currency requirements for the live Elixir storefront.
---

The user approved the six products and their KWD prices from the selected storefront design, then supplied a quantity of ten for each product.

**Why:** These were explicit answers during conversion of the approved design into a live storefront.

**How to apply:** Use Shopify as the sales source of truth. Do not interpret the approved numeric prices as USD, and verify Shopify's actual store currency before publishing them. Never reset stock to ten during routine startup or redeployment.

Shopify can still report USD after the user says they changed the currency. Do not repeatedly ask them to confirm the same action; request a screenshot of the currency setting and verify the selected store.

**Why:** Two user confirmations did not change the currency returned by the connected Shopify store.

**How to apply:** Keep catalog publication blocked rather than silently converting prices or selling in the wrong currency.
