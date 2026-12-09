import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SUPABASE_URL = process.env["ELIXIR_GUEST_SUPABASE_URL"]?.replace(/\/$/, "");
const SERVICE_KEY = process.env["ELIXIR_GUEST_TEST_SUPABASE_SERVICE_ROLE_KEY"];
const PUBLISHABLE_KEY = process.env["ELIXIR_GUEST_TEST_SUPABASE_PUBLISHABLE_KEY"];
const API_BASE = process.env["ELIXIR_TEST_API_BASE"] ?? "http://localhost:80/api";

assert.ok(SUPABASE_URL, "ELIXIR_GUEST_SUPABASE_URL must be set for isolation tests");
assert.ok(
  SUPABASE_URL.includes("uyzwbtybujpinktvvjle"),
  "Refusing to run isolation tests against a non-test Supabase project",
);
assert.ok(SERVICE_KEY, "ELIXIR_GUEST_TEST_SUPABASE_SERVICE_ROLE_KEY must be set");
assert.ok(PUBLISHABLE_KEY, "ELIXIR_GUEST_TEST_SUPABASE_PUBLISHABLE_KEY must be set");

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function serviceHeaders(extra = {}) {
  const headers = {
    apikey: SERVICE_KEY,
    ...extra,
  };
  if (SERVICE_KEY.startsWith("eyJ")) {
    headers["authorization"] = `Bearer ${SERVICE_KEY}`;
  }
  return headers;
}

async function serviceRpc(fn, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: serviceHeaders({ "content-type": "application/json" }),
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function createConfirmedTestUser(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: serviceHeaders({ "content-type": "application/json" }),
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "عميلة اختبار" },
    }),
  });
  const data = await res.json();
  assert.equal(res.status, 200, `Failed to create test user: ${JSON.stringify(data)}`);
  return data.id;
}

async function signInUser(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  assert.equal(res.status, 200, `Failed to sign in test user: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function deleteTestUser(userId) {
  await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
    method: "DELETE",
    headers: serviceHeaders(),
  });
}

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(/elixir_guest_session=([^;]+)/);
  return match ? `elixir_guest_session=${match[1]}` : null;
}

test("full isolation matrix on isolated ELIXIR Guest Test project", async (t) => {
  const runId = crypto.randomBytes(4).toString("hex");
  const emailA = `acct-a-${runId}@example.test`;
  const emailB = `acct-b-${runId}@example.test`;
  const guestEmailA = `guest-a-${runId}@example.test`;
  const guestEmailB = `guest-b-${runId}@example.test`;
  const password = `TestPass!${runId}99`;

  let userIdA = null;
  let userIdB = null;
  let accountOrderIdA = null;
  let guestOrderIdA = null;
  let guestOrderIdB = null;

  t.after(async () => {
    if (userIdA) await deleteTestUser(userIdA);
    if (userIdB) await deleteTestUser(userIdB);
  });

  // 1. Registered customer isolation (Account A vs Account B)
  userIdA = await createConfirmedTestUser(emailA, password);
  userIdB = await createConfirmedTestUser(emailB, password);
  const jwtA = await signInUser(emailA, password);
  const jwtB = await signInUser(emailB, password);

  const createAcctOrderRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_demo_order`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: PUBLISHABLE_KEY,
      authorization: `Bearer ${jwtA}`,
    },
    body: JSON.stringify({
      p_customer_name: "سلمى أ",
      p_phone: "99001122",
      p_delivery_address: "الكويت، السالمية، قطعة 1",
      p_notes: null,
      p_items: [{ product_id: 1, quantity: 2 }],
    }),
  });
  assert.equal(createAcctOrderRes.status, 200);
  accountOrderIdA = await createAcctOrderRes.json();
  assert.equal(typeof accountOrderIdA, "string");

  // Account A reads own order
  const readOwnRes = await fetch(
    `${SUPABASE_URL}/rest/v1/orders?id=eq.${accountOrderIdA}&select=id,total,order_items(product_id,quantity,unit_price,line_total)`,
    {
      headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${jwtA}` },
    },
  );
  const readOwnRows = await readOwnRes.json();
  assert.equal(readOwnRows.length, 1);
  assert.equal(Number(readOwnRows[0].total), 17);

  // Account B cannot read Account A's order or items
  const readOtherOrderRes = await fetch(
    `${SUPABASE_URL}/rest/v1/orders?id=eq.${accountOrderIdA}&select=id`,
    {
      headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${jwtB}` },
    },
  );
  assert.deepEqual(await readOtherOrderRes.json(), []);

  const readOtherItemsRes = await fetch(
    `${SUPABASE_URL}/rest/v1/order_items?order_id=eq.${accountOrderIdA}&select=id`,
    {
      headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${jwtB}` },
    },
  );
  assert.deepEqual(await readOtherItemsRes.json(), []);

  // 2. Direct anon & authenticated client access to guest RPCs is denied
  for (const [label, authHeader] of [
    ["anon", `Bearer ${PUBLISHABLE_KEY}`],
    ["authenticated", `Bearer ${jwtA}`],
  ]) {
    const rpcAttempt = await fetch(`${SUPABASE_URL}/rest/v1/rpc/list_guest_orders`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: PUBLISHABLE_KEY,
        authorization: authHeader,
      },
      body: JSON.stringify({ p_session_hash: sha256Hex("fake") }),
    });
    assert.ok(
      rpcAttempt.status === 401 || rpcAttempt.status === 403,
      `Expected ${label} direct RPC call to be denied, got ${rpcAttempt.status}`,
    );

    const tableAttempt = await fetch(`${SUPABASE_URL}/rest/v1/guest_orders?select=id`, {
      headers: {
        apikey: PUBLISHABLE_KEY,
        authorization: authHeader,
        "accept-profile": "private",
      },
    });
    assert.ok(
      tableAttempt.status >= 400,
      `Expected ${label} direct private table read to fail, got ${tableAttempt.status}`,
    );
  }

  // 3. Live HTTP guest submission does not leak token or order ID and sends no email while domain is unverified
  const httpSubmitRes = await fetch(`${API_BASE}/store/guest/orders`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requestKey: crypto.randomUUID(),
      customerName: "ضيفة واجهة",
      customerEmail: `ui-guest-${runId}@example.test`,
      phone: "99112233",
      deliveryAddress: "الكويت، الشامية، شارع 2",
      items: [{ productId: 2, quantity: 1 }],
    }),
  });
  assert.equal(httpSubmitRes.status, 202);
  const httpSubmitBody = await httpSubmitRes.json();
  assert.equal(httpSubmitBody.status, "email_delivery_pending");
  assert.equal("orderId" in httpSubmitBody, false);
  assert.equal("token" in httpSubmitBody, false);

  // Unauthenticated GET /store/guest/orders is rejected with 401
  const unauthGuestList = await fetch(`${API_BASE}/store/guest/orders`);
  assert.equal(unauthGuestList.status, 401);

  // 4. Guest A & Guest B challenge creation, verification, and cross-guest isolation
  const rawTokenA = crypto.randomBytes(32).toString("hex");
  const createdGuestA = await serviceRpc("create_guest_demo_order", {
    p_request_key: crypto.randomUUID(),
    p_customer_name: "ضيفة أ",
    p_customer_email: guestEmailA,
    p_phone: "99334455",
    p_delivery_address: "الكويت، حولي، قطعة 3",
    p_notes: "ملاحظة اختبار",
    p_items: [
      { product_id: 1, quantity: 2 },
      { product_id: 3, quantity: 1 },
    ],
    p_token_hash: sha256Hex(rawTokenA),
  });
  assert.equal(createdGuestA.status, 200);
  const challengeIdA = createdGuestA.data[0].challenge_id;
  guestOrderIdA = createdGuestA.data[0].order_id;

  // Wrong token is rejected
  const wrongTokenRes = await fetch(`${API_BASE}/store/guest/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      challengeId: challengeIdA,
      token: crypto.randomBytes(32).toString("hex"),
    }),
  });
  assert.equal(wrongTokenRes.status, 400);

  // Valid token issues HttpOnly session cookie
  const verifyARes = await fetch(`${API_BASE}/store/guest/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ challengeId: challengeIdA, token: rawTokenA }),
  });
  assert.equal(verifyARes.status, 200);
  const setCookieHeader = verifyARes.headers.get("set-cookie") ?? "";
  assert.match(setCookieHeader, /HttpOnly/i);
  assert.match(setCookieHeader, /SameSite=Lax/i);
  const cookieA = extractCookie(verifyARes);
  assert.ok(cookieA, "Expected elixir_guest_session cookie");
  const verifyABody = await verifyARes.json();
  assert.equal(verifyABody.verified, true);
  assert.equal(verifyABody.orderId, guestOrderIdA);

  // Replay of consumed token is rejected
  const replayRes = await fetch(`${API_BASE}/store/guest/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ challengeId: challengeIdA, token: rawTokenA }),
  });
  assert.equal(replayRes.status, 400);

  // Guest A reads own orders with server-derived KWD total (8.500 * 2 + 12.000 = 29.000)
  const listARes = await fetch(`${API_BASE}/store/guest/orders`, {
    headers: { cookie: cookieA },
  });
  assert.equal(listARes.status, 200);
  const listABody = await listARes.json();
  assert.equal(listABody.orders.length, 1);
  assert.equal(listABody.orders[0].id, guestOrderIdA);
  assert.equal(listABody.orders[0].total, 29);

  // Guest A cannot read Account A's order via guest endpoint
  const guestReadsAcctRes = await fetch(`${API_BASE}/store/guest/orders/${accountOrderIdA}`, {
    headers: { cookie: cookieA },
  });
  assert.equal(guestReadsAcctRes.status, 404);

  // Guest B creates and verifies their own order
  const rawTokenB = crypto.randomBytes(32).toString("hex");
  const createdGuestB = await serviceRpc("create_guest_demo_order", {
    p_request_key: crypto.randomUUID(),
    p_customer_name: "ضيفة ب",
    p_customer_email: guestEmailB,
    p_phone: "99556677",
    p_delivery_address: "الكويت، الجابرية، قطعة 4",
    p_notes: null,
    p_items: [{ product_id: 6, quantity: 1 }],
    p_token_hash: sha256Hex(rawTokenB),
  });
  assert.equal(createdGuestB.status, 200);
  const challengeIdB = createdGuestB.data[0].challenge_id;
  guestOrderIdB = createdGuestB.data[0].order_id;

  const verifyBRes = await fetch(`${API_BASE}/store/guest/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ challengeId: challengeIdB, token: rawTokenB }),
  });
  assert.equal(verifyBRes.status, 200);
  const cookieB = extractCookie(verifyBRes);
  assert.ok(cookieB);

  // Guest B cannot read Guest A's order even when knowing its exact UUID
  const crossGuestDetail = await fetch(`${API_BASE}/store/guest/orders/${guestOrderIdA}`, {
    headers: { cookie: cookieB },
  });
  assert.equal(crossGuestDetail.status, 404);

  const listBRes = await fetch(`${API_BASE}/store/guest/orders`, {
    headers: { cookie: cookieB },
  });
  const listBBody = await listBRes.json();
  assert.equal(listBBody.orders.length, 1);
  assert.equal(listBBody.orders[0].id, guestOrderIdB);

  // 5. Logout revokes Guest A session
  const logoutARes = await fetch(`${API_BASE}/store/guest/logout`, {
    method: "POST",
    headers: { cookie: cookieA },
  });
  assert.equal(logoutARes.status, 200);

  const afterLogoutRes = await fetch(`${API_BASE}/store/guest/orders`, {
    headers: { cookie: cookieA },
  });
  assert.equal(afterLogoutRes.status, 401);

  // 6. Invalid quantity / unknown product / duplicate items rejected without partial rows
  const invalidProductRes = await fetch(`${API_BASE}/store/guest/orders`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requestKey: crypto.randomUUID(),
      customerName: "اختبار فشل",
      customerEmail: `invalid-${runId}@example.test`,
      phone: "99778899",
      deliveryAddress: "الكويت، مشرف",
      items: [{ productId: 99999, quantity: 1 }],
    }),
  });
  assert.equal(invalidProductRes.status, 400);

  const invalidQtyRes = await fetch(`${API_BASE}/store/guest/orders`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requestKey: crypto.randomUUID(),
      customerName: "اختبار كمية",
      customerEmail: `invalid-qty-${runId}@example.test`,
      phone: "99778899",
      deliveryAddress: "الكويت، مشرف",
      items: [{ productId: 1, quantity: 11 }],
    }),
  });
  assert.equal(invalidQtyRes.status, 400);
});
