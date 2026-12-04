import catalog from "../data/elixir-catalog.json";
import { approvedProducts } from "../data/elixir-approved-products";
import { shopifyStorefrontRequest } from "./shopifyStorefrontClient";
import { STORE_CURRENCY, requireStoreCurrency, CommerceConfigurationError } from "./elixir-currency";

type Metadata = {
  id: number; productId: string; variantId: string; name: string; type: string; category: string;
  description: string; price: number; image: string; ingredients: string; use: string;
  skin: string[]; concern: string[];
};
type Variant = { id: string; availableForSale: boolean; price: { amount: string; currencyCode: string } };
type Node = { id: string; title: string; description: string; variants: { nodes: Variant[] } };
const metadata = catalog as Metadata[];
let productCache: { expires: number; products: ReturnType<typeof mapProduct>[] } | undefined;
function mapProduct(node: Node, item: Metadata) {
  const variant = node.variants.nodes.find(v => v.id === item.variantId);
  if (!variant) throw new Error("Shopify product variant is unavailable");
  requireStoreCurrency(variant.price.currencyCode);
  return { ...item, name: node.title, description: item.description || node.description, variantId: variant.id,
    price: Number(variant.price.amount), currency: STORE_CURRENCY, available: variant.availableForSale };
}
export async function getStoreProducts() {
  if (productCache && productCache.expires > Date.now()) return productCache.products;
  // Deliberate pre-publication browsing state, not a fallback on Shopify errors.
  if (!metadata.length) return approvedProducts;
  const result = await shopifyStorefrontRequest<{ nodes: Array<Node | null> }>(`query($ids:[ID!]!) {
    nodes(ids:$ids) { ... on Product { id title description variants(first:10) { nodes { id availableForSale price { amount currencyCode } } } } }
  }`, { ids: metadata.map(item => item.productId) });
  const products = metadata.flatMap(item => {
    const node = result.nodes.find(n => n?.id === item.productId);
    return node ? [mapProduct(node, item)] : [];
  });
  productCache = { products, expires: Date.now() + 30_000 };
  return products;
}

type CartNode = {
  id: string; checkoutUrl: string; cost: { totalAmount: { amount: string; currencyCode: string } };
  lines: { nodes: Array<{ id: string; quantity: number; merchandise: { id: string } }> };
};
const cartFields = `id checkoutUrl cost { totalAmount { amount currencyCode } } lines(first:100) { nodes { id quantity merchandise { ... on ProductVariant { id } } } }`;
type CartPayload = { cart: CartNode | null; userErrors: Array<{ message: string }> };
function checked(payload: CartPayload): CartNode {
  if (payload.userErrors.length) throw new Error(payload.userErrors.map(e => e.message).join("، "));
  if (!payload.cart) throw new Error("تعذر الوصول إلى السلة، أعيدي المحاولة.");
  requireStoreCurrency(payload.cart.cost.totalAmount.currencyCode);
  return payload.cart;
}
export async function synchronizeCart(input: { cartId?: string; lines: Array<{ variantId: string; quantity: number }> }) {
  if (!metadata.length) {
    throw new CommerceConfigurationError("لم يُفعّل الدفع بعد: يجب توحيد عملة متجر Shopify على KWD وربط المنتجات قبل إتمام الطلب.");
  }
  // A stale browser or direct API call must not bypass the KWD-only catalog.
  const products = await getStoreProducts();
  for (const product of products) requireStoreCurrency(product.currency);
  if (new Set(input.lines.map(l => l.variantId)).size !== input.lines.length) throw new Error("لا يمكن تكرار المنتج في السلة.");
  const allowed = new Set(metadata.map(item => item.variantId));
  if (input.lines.some(line => !allowed.has(line.variantId))) throw new Error("أحد المنتجات غير متاح في متجر إكسير.");
  let cart: CartNode | null = null;
  if (input.cartId) {
    const result = await shopifyStorefrontRequest<{ cart: CartNode | null }>(`query($id:ID!) { cart(id:$id) { ${cartFields} } }`, { id: input.cartId });
    cart = result.cart;
    if (cart) requireStoreCurrency(cart.cost.totalAmount.currencyCode);
  }
  if (!cart) {
    const result = await shopifyStorefrontRequest<{ cartCreate: CartPayload }>(`mutation($input:CartInput!) { cartCreate(input:$input) { cart { ${cartFields} } userErrors { message } } }`,
      { input: { lines: input.lines.map(line => ({ merchandiseId: line.variantId, quantity: line.quantity })) } });
    cart = checked(result.cartCreate);
  } else {
    const previous = cart.lines.nodes;
    const removed = previous.filter(line => !input.lines.some(wanted => wanted.variantId === line.merchandise.id));
    if (removed.length) {
      const result = await shopifyStorefrontRequest<{ cartLinesRemove: CartPayload }>(`mutation($cartId:ID!,$lineIds:[ID!]!) { cartLinesRemove(cartId:$cartId,lineIds:$lineIds) { cart { ${cartFields} } userErrors { message } } }`,
        { cartId: cart.id, lineIds: removed.map(line => line.id) });
      cart = checked(result.cartLinesRemove);
    }
    const updated = input.lines.flatMap(wanted => {
      const existing = previous.find(line => line.merchandise.id === wanted.variantId);
      return existing && existing.quantity !== wanted.quantity ? [{ id: existing.id, quantity: wanted.quantity }] : [];
    });
    if (updated.length) {
      const result = await shopifyStorefrontRequest<{ cartLinesUpdate: CartPayload }>(`mutation($cartId:ID!,$lines:[CartLineUpdateInput!]!) { cartLinesUpdate(cartId:$cartId,lines:$lines) { cart { ${cartFields} } userErrors { message } } }`, { cartId: cart.id, lines: updated });
      cart = checked(result.cartLinesUpdate);
    }
    const added = input.lines.filter(wanted => !previous.some(line => line.merchandise.id === wanted.variantId));
    if (added.length) {
      const result = await shopifyStorefrontRequest<{ cartLinesAdd: CartPayload }>(`mutation($cartId:ID!,$lines:[CartLineInput!]!) { cartLinesAdd(cartId:$cartId,lines:$lines) { cart { ${cartFields} } userErrors { message } } }`,
        { cartId: cart.id, lines: added.map(line => ({ merchandiseId: line.variantId, quantity: line.quantity })) });
      cart = checked(result.cartLinesAdd);
    }
  }
  requireStoreCurrency(cart.cost.totalAmount.currencyCode);
  const checkout = new URL(cart.checkoutUrl);
  // Only a development preview uses the password-gated store preview route.
  if (process.env.NODE_ENV !== "production") checkout.searchParams.set("channel", "online_store");
  return {
    id: cart.id, checkoutUrl: checkout.toString(), total: Number(cart.cost.totalAmount.amount),
    currency: STORE_CURRENCY,
    lines: cart.lines.nodes.map(line => ({ variantId: line.merchandise.id, quantity: line.quantity })),
  };
}
