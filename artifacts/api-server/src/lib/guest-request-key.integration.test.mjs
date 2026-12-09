import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const enabled = process.env["ELIXIR_RUN_GUEST_DB_INTEGRATION"] === "1";
const projectUrl = process.env["ELIXIR_GUEST_SUPABASE_URL"]?.replace(/\/$/, "");
const serviceKey = process.env["ELIXIR_GUEST_TEST_SUPABASE_SERVICE_ROLE_KEY"];

function hash(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function headers(extra = {}) {
  const result = { apikey: serviceKey, ...extra };
  if (serviceKey?.startsWith("eyJ")) {
    result.authorization = `Bearer ${serviceKey}`;
  }
  return result;
}

async function rpc(name, body) {
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: headers({ "content-type": "application/json" }),
    body: JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
  };
}

test(
  "request_key retries preserve original order data, reject another email, and return no other customer's order ID",
  { skip: !enabled },
  async (t) => {
    assert.ok(
      projectUrl?.includes("uyzwbtybujpinktvvjle"),
      "Refusing to run guest-order integration tests outside ELIXIR Guest Test",
    );
    assert.ok(serviceKey, "Test-project service key is required");

    const productResponse = await fetch(
      `${projectUrl}/rest/v1/products?select=id,available&available=eq.true&order=id.asc`,
      { headers: headers() },
    );
    assert.equal(productResponse.status, 200);
    const availableProducts = await productResponse.json();
    if (availableProducts.length < 2) {
      t.skip("The isolated test project needs two available products; this test will not modify product data.");
      return;
    }

    const productA = availableProducts[0].id;
    const productB = availableProducts[1].id;
    const unique = crypto.randomBytes(6).toString("hex");
    const sharedKey = crypto.randomUUID();
    const emailA = `request-key-a-${unique}@example.test`;
    const emailB = `request-key-b-${unique}@example.test`;
    const tokenA = crypto.randomBytes(32).toString("hex");
    const tokenRetry = crypto.randomBytes(32).toString("hex");
    const sessionHash = hash(crypto.randomBytes(32).toString("hex"));

    const original = await rpc("create_guest_demo_order", {
      p_request_key: sharedKey,
      p_customer_name: "طلب أصلي",
      p_customer_email: emailA,
      p_phone: "99112233",
      p_delivery_address: "العنوان الأصلي، الكويت",
      p_notes: "ملاحظة أصلية",
      p_items: [{ product_id: productA, quantity: 1 }],
      p_token_hash: hash(tokenA),
    });
    assert.equal(original.status, 200, JSON.stringify(original.body));
    const originalOrderId = original.body[0].order_id;

    const changedSameOwner = await rpc("create_guest_demo_order", {
      p_request_key: sharedKey,
      p_customer_name: "اسم مختلف",
      p_customer_email: emailA,
      p_phone: "99445566",
      p_delivery_address: "عنوان مختلف، الكويت",
      p_notes: "ملاحظة مختلفة",
      p_items: [{ product_id: productB, quantity: 3 }],
      p_token_hash: hash(tokenRetry),
    });
    assert.equal(changedSameOwner.status, 200, JSON.stringify(changedSameOwner.body));
    assert.equal(changedSameOwner.body[0].order_id, originalOrderId);

    const verified = await rpc("complete_guest_verification", {
      p_challenge_id: changedSameOwner.body[0].challenge_id,
      p_token_hash: hash(tokenRetry),
      p_session_hash: sessionHash,
    });
    assert.equal(verified.status, 200, JSON.stringify(verified.body));
    assert.equal(verified.body[0].verified, true);

    const readOriginal = await rpc("list_guest_orders", {
      p_session_hash: sessionHash,
    });
    assert.equal(readOriginal.status, 200, JSON.stringify(readOriginal.body));
    const ownOrders = readOriginal.body[0].orders;
    assert.equal(ownOrders.length, 1);
    assert.equal(ownOrders[0].id, originalOrderId);
    assert.equal(ownOrders[0].customer_name, "طلب أصلي");
    assert.equal(ownOrders[0].delivery_address, "العنوان الأصلي، الكويت");
    assert.equal(ownOrders[0].notes, "ملاحظة أصلية");
    assert.equal(ownOrders[0].order_items.length, 1);
    assert.equal(ownOrders[0].order_items[0].product_id, productA);
    assert.equal(ownOrders[0].order_items[0].quantity, 1);

    const otherEmailToken = crypto.randomBytes(32).toString("hex");
    const otherEmailRetry = await rpc("create_guest_demo_order", {
      p_request_key: sharedKey,
      p_customer_name: "طلب لمستخدم آخر",
      p_customer_email: emailB,
      p_phone: "99887766",
      p_delivery_address: "عنوان مختلف، الكويت",
      p_notes: null,
      p_items: [{ product_id: productB, quantity: 1 }],
      p_token_hash: hash(otherEmailToken),
    });
    assert.ok(otherEmailRetry.status >= 400);
    assert.equal(
      JSON.stringify(otherEmailRetry.body).includes(originalOrderId),
      false,
      "Another email must not receive the original order ID in the error",
    );

    const readAfterRejectedRetry = await rpc("list_guest_orders", {
      p_session_hash: sessionHash,
    });
    assert.equal(readAfterRejectedRetry.status, 200);
    assert.equal(readAfterRejectedRetry.body[0].orders.length, 1);
    assert.equal(readAfterRejectedRetry.body[0].orders[0].id, originalOrderId);
    assert.equal(readAfterRejectedRetry.body[0].orders[0].order_items[0].product_id, productA);
  },
);

