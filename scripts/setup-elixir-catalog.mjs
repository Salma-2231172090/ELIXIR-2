import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// Explicit merchant-approved setup only; never runs at server startup.
const admin = (query, variables = {}) => {
  const result = JSON.parse(execFileSync("node", ["shopify-admin-api.mjs", JSON.stringify({ query, variables })], { encoding: "utf8" }));
  return result.data;
};
const setup = admin(`query { shop { currencyCode } publications(first:20) { nodes { id name } } products(first:100) { nodes { id handle } } }`);
if (setup.shop.currencyCode !== "KWD") {
  throw new Error("Set Shopify store currency to KWD before running the approved KWD catalog setup. No products were changed.");
}
const publication = setup.publications.nodes.find(p => /replit/i.test(p.name));
if (!publication) throw new Error("Replit Sales Channel publication is not provisioned; no products were changed.");
const source = readFileSync("artifacts/mockup-sandbox/src/components/mockups/elixir/Elixir.tsx", "utf8");
const raw = source.match(/const products: Product\[\] = (\[[\s\S]*?\n\]);/);
if (!raw) throw new Error("Approved product catalog was not found");
const products = Function(`"use strict"; return (${raw[1]})`)();
const mappingPath = "artifacts/api-server/src/data/elixir-catalog.json";
let mappings = JSON.parse(readFileSync(mappingPath, "utf8"));
for (const item of products) {
  const handle = `elixir-product-${item.id}`;
  let product = setup.products.nodes.find(p => p.handle === handle);
  if (!product) {
    const created = admin(`mutation($product:ProductCreateInput!) { productCreate(product:$product) { product { id handle } userErrors { message } } }`, {
      product: { title: item.name, handle, vendor: "ELIXIR | إكسير", productType: item.type, status: "ACTIVE", descriptionHtml: `<p>${item.description}</p><h3>المكونات</h3><p>${item.ingredients}</p><h3>طريقة الاستخدام</h3><p>${item.use}</p>` }
    });
    product = created.productCreate.product;
  }
  const details = admin(`query($id:ID!) { product(id:$id) { variants(first:1) { nodes { id } } } }`, { id: product.id });
  const variant = details.product.variants.nodes[0];
  // Merchant explicitly approved ten available units for each product.
  // Only initialize new tracked items; a rerun must not reset real sold stock.
  admin(`mutation($productId:ID!,$variants:[ProductVariantsBulkInput!]!) { productVariantsBulkUpdate(productId:$productId,variants:$variants) { productVariants { id price } userErrors { message } } }`, {
    productId: product.id, variants: [{ id: variant.id, price: String(item.price), inventoryPolicy: "DENY" }]
  });
  const inventory = admin(`query($id:ID!) { productVariant(id:$id) { inventoryItem { id tracked } } locations(first:1) { nodes { id } } }`, { id: variant.id });
  const inventoryId = inventory.productVariant.inventoryItem.id;
  const locationId = inventory.locations.nodes[0]?.id;
  if (!locationId) throw new Error("No inventory location is available");
  if (!inventory.productVariant.inventoryItem.tracked) {
    admin(`mutation($id:ID!,$input:InventoryItemInput!) { inventoryItemUpdate(id:$id,input:$input) { inventoryItem { id tracked } userErrors { message } } }`, {id:inventoryId,input:{tracked:true}});
    admin(`mutation($inventoryItemId:ID!,$locationId:ID!) { inventoryActivate(inventoryItemId:$inventoryItemId,locationId:$locationId) { inventoryLevel { id } userErrors { message } } }`, {inventoryItemId:inventoryId,locationId});
    admin(`mutation($input:InventorySetQuantitiesInput!) { inventorySetQuantities(input:$input) { inventoryAdjustmentGroup { id } userErrors { message } } }`, {input:{name:"available",reason:"correction",ignoreCompareQuantity:true,quantities:[{inventoryItemId:inventoryId,locationId,quantity:10}]}});
  }
  admin(`mutation($id:ID!,$publicationId:ID!) { publishablePublish(id:$id,input:[{publicationId:$publicationId}]) { userErrors { message } } }`, { id:product.id, publicationId:publication.id });
  const { rating, ...metadata } = item;
  mappings = mappings.filter(p => p.id !== item.id);
  mappings.push({ ...metadata, handle, productId:product.id, variantId:variant.id });
  writeFileSync(mappingPath, JSON.stringify(mappings, null, 2) + "\n");
  console.log(`Configured ${item.name}; price ${item.price} KWD; inventory initialized to ten units for new items.`);
}
