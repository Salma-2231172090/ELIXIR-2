---
name: Elixir commerce approvals
description: Approved catalog, inventory, and currency requirements for the live Elixir storefront.
---

The user approved the six products and their KWD prices from the selected storefront design, then supplied a quantity of ten for each product.

**Why:** These were explicit answers during conversion of the approved design into a live storefront.

**How to apply:** Use Shopify as the sales source of truth. Do not interpret the approved numeric prices as USD, and verify Shopify's actual store currency before publishing them. Never reset stock to ten during routine startup or redeployment.

The user explicitly requires KWD as the fixed default for every price, the cart, and checkout, with no conversion to USD. Do not offer changing the prices to dollars again.

**Why:** The user repeated this requirement after the currency mismatch blocked purchasing.

**How to apply:** Verify the provider's actual currency rather than relabeling USD amounts. Changing or disconnecting the Shopify provider requires an explicit decision; disconnecting alone does not enable payments.

The user explicitly requires product display, prices, and adding products to the shopping bag to work independently of Shopify's currency.

**Why:** The user repeatedly requested usable product buttons and a KWD shopping bag rather than disabling browsing and selection over the payment-provider currency mismatch.

**How to apply:** Allow a clearly identified local shopping bag in KWD. Do not confuse adding to this bag with submitting an order or accepting payment; actual checkout still needs a working KWD-compatible provider.

Shopify can still report USD after the user says they changed the currency. Do not repeatedly ask them to confirm the same action; request a screenshot of the currency setting and verify the selected store.

**Why:** Two user confirmations did not change the currency returned by the connected Shopify store.

**How to apply:** Keep catalog publication blocked rather than silently converting prices or selling in the wrong currency.
