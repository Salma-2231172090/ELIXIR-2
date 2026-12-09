import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SUPABASE_URL = process.env["ELIXIR_GUEST_SUPABASE_URL"]?.replace(/\/$/, "");
const SERVICE_KEY = process.env["ELIXIR_GUEST_TEST_SUPABASE_SERVICE_ROLE_KEY"];
const PUBLISHABLE_KEY = process.env["ELIXIR_GUEST_TEST_SUPABASE_PUBLISHABLE_KEY"];
const API_BASE = process.env["ELIXIR_TEST_API_BASE"] ?? "http://localhost:80/api";
const TEST_APP_ORIGIN =
  process.env["ELIXIR_TEST_APP_ORIGIN"] ?? "https://store.example";
const runDbIntegration = process.env["ELIXIR_RUN_GUEST_DB_INTEGRATION"] === "1";

assert.ok(SUPABASE_URL, "ELIXIR_GUEST_SUPABASE_URL must be set for isolation tests");
assert.ok(
  SUPABASE_URL.includes("uyzwbtybujpinktvvjle"),
  "Refusing to run isolation tests against a non-test Supabase project",
);
assert.ok(SERVICE_KEY, "ELIXIR_GUEST_TEST_SUPABASE_SERVICE_ROLE_KEY must be set");
assert.ok(PUBLISHABLE_KEY, "ELIXIR_GUEST_TEST_SUPABASE_PUBLISHABLE_KEY must be set");

function testDb(name, fn) {
  test(name, { skip: !runDbIntegration }, fn);
}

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

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(/elixir_guest_session=([^;]+)/);
  return match ? `elixir_guest_session=${match[1]}` : null;
}

testDb("unauthenticated (anon) clients cannot call any guest RPC or read private tables directly", async () => {
  const rpcCases = [
    [
      "create_guest_demo_order",
      {
        p_request_key: crypto.randomUUID(),
        p_customer_name: "مجهول",
        p_customer_email: "anon@example.test",
        p_phone: "99000000",
        p_delivery_address: "الكويت",
        p_notes: null,
        p_items: [{ product_id: 1, quantity: 1 }],
        p_token_hash: sha256Hex("x"),
      },
    ],
    ["complete_guest_verification", { p_challenge_id: crypto.randomUUID(), p_token_hash: sha256Hex("x"), p_session_hash: sha256Hex("y") }],
    ["list_guest_orders", { p_session_hash: sha256Hex("x") }],
    ["get_guest_order", { p_session_hash: sha256Hex("x"), p_order_id: crypto.randomUUID() }],
    ["revoke_guest_session", { p_session_hash: sha256Hex("x") }],
  ];

  for (const [fn, payload] of rpcCases) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: PUBLISHABLE_KEY,
        authorization: `Bearer ${PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify(payload),
    });
    assert.ok(
      res.status === 401 || res.status === 403,
      `Expected anon RPC ${fn} to be denied (401/403), got ${res.status}`,
    );
  }

  for (const table of ["guest_orders", "guest_order_items", "guest_email_challenges", "guest_sessions"]) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=id`, {
      headers: {
        apikey: PUBLISHABLE_KEY,
        authorization: `Bearer ${PUBLISHABLE_KEY}`,
        "accept-profile": "private",
      },
    });
    assert.ok(
      res.status >= 400,
      `Expected anon direct read of private.${table} to fail, got ${res.status}`,
    );
  }
});

test("CSRF protection blocks cross-origin POSTs and responses enforce Cache-Control: no-store", async () => {
  const crossOriginRes = await fetch(`${API_BASE}/store/guest/logout`, {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
    },
  });
  assert.equal(crossOriginRes.status, 403);
  assert.equal(crossOriginRes.headers.get("cache-control"), "no-store");

  const badOriginOnlyRes = await fetch(`${API_BASE}/store/guest/orders`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://attacker.example",
    },
    body: JSON.stringify({}),
  });
  assert.equal(badOriginOnlyRes.status, 403);

  const unauthGetRes = await fetch(`${API_BASE}/store/guest/orders`);
  assert.equal(unauthGetRes.status, 401);
  assert.equal(unauthGetRes.headers.get("cache-control"), "no-store");
});

testDb("guest A cannot view guest B orders even with exact UUID, and logout revokes session", async () => {
  const runId = crypto.randomBytes(4).toString("hex");
  const rawTokenA = crypto.randomBytes(32).toString("hex");
  const rawTokenB = crypto.randomBytes(32).toString("hex");

  const createdA = await serviceRpc("create_guest_demo_order", {
    p_request_key: crypto.randomUUID(),
    p_customer_name: "ضيفة أ",
    p_customer_email: `iso-a-${runId}@example.test`,
    p_phone: "99334455",
    p_delivery_address: "الكويت، حولي، قطعة 3",
    p_notes: null,
    p_items: [{ product_id: 1, quantity: 2 }],
    p_token_hash: sha256Hex(rawTokenA),
  });
  assert.equal(createdA.status, 200);
  const { order_id: orderIdA, challenge_id: challengeIdA } = createdA.data[0];

  const createdB = await serviceRpc("create_guest_demo_order", {
    p_request_key: crypto.randomUUID(),
    p_customer_name: "ضيفة ب",
    p_customer_email: `iso-b-${runId}@example.test`,
    p_phone: "99556677",
    p_delivery_address: "الكويت، الجابرية، قطعة 4",
    p_notes: null,
    p_items: [{ product_id: 6, quantity: 1 }],
    p_token_hash: sha256Hex(rawTokenB),
  });
  assert.equal(createdB.status, 200);
  const { order_id: orderIdB, challenge_id: challengeIdB } = createdB.data[0];

  const verifyA = await fetch(`${API_BASE}/store/guest/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: TEST_APP_ORIGIN },
    body: JSON.stringify({ challengeId: challengeIdA, token: rawTokenA }),
  });
  assert.equal(verifyA.status, 200);
  assert.match(verifyA.headers.get("set-cookie") ?? "", /HttpOnly/i);
  assert.match(verifyA.headers.get("set-cookie") ?? "", /SameSite=Lax/i);
  const cookieA = extractCookie(verifyA);
  assert.ok(cookieA);

  const verifyB = await fetch(`${API_BASE}/store/guest/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: TEST_APP_ORIGIN },
    body: JSON.stringify({ challengeId: challengeIdB, token: rawTokenB }),
  });
  assert.equal(verifyB.status, 200);
  const cookieB = extractCookie(verifyB);
  assert.ok(cookieB);

  // Guest B cannot read Guest A's order even when knowing its exact UUID
  const crossRead = await fetch(`${API_BASE}/store/guest/orders/${orderIdA}`, {
    headers: { cookie: cookieB },
  });
  assert.equal(crossRead.status, 404);

  // Guest B list only contains Guest B's order
  const listB = await fetch(`${API_BASE}/store/guest/orders`, {
    headers: { cookie: cookieB },
  });
  assert.equal(listB.status, 200);
  const listBBody = await listB.json();
  assert.equal(listBBody.orders.length, 1);
  assert.equal(listBBody.orders[0].id, orderIdB);

  // Logout revokes Guest A's session immediately
  const logoutA = await fetch(`${API_BASE}/store/guest/logout`, {
    method: "POST",
    headers: { cookie: cookieA, origin: TEST_APP_ORIGIN },
  });
  assert.equal(logoutA.status, 200);

  const afterLogout = await fetch(`${API_BASE}/store/guest/orders`, {
    headers: { cookie: cookieA },
  });
  assert.equal(afterLogout.status, 401);
});

testDb("email challenges: multiple challenges expire older one, 5 wrong attempts lock out, and replay is rejected", async () => {
  const runId = crypto.randomBytes(4).toString("hex");
  const requestKey = crypto.randomUUID();
  const email = `challenge-${runId}@example.test`;
  const token1 = crypto.randomBytes(32).toString("hex");
  const token2 = crypto.randomBytes(32).toString("hex");
  const token3 = crypto.randomBytes(32).toString("hex");

  // Challenge 1
  const c1 = await serviceRpc("create_guest_demo_order", {
    p_request_key: requestKey,
    p_customer_name: "ضيفة تحدي",
    p_customer_email: email,
    p_phone: "99112233",
    p_delivery_address: "الكويت، الشامية",
    p_notes: null,
    p_items: [{ product_id: 2, quantity: 1 }],
    p_token_hash: sha256Hex(token1),
  });
  assert.equal(c1.status, 200);
  const orderId1 = c1.data[0].order_id;
  const challengeId1 = c1.data[0].challenge_id;

  // Retry with same request_key creates Challenge 2 on the same order and expires Challenge 1
  const c2 = await serviceRpc("create_guest_demo_order", {
    p_request_key: requestKey,
    p_customer_name: "ضيفة تحدي",
    p_customer_email: email,
    p_phone: "99112233",
    p_delivery_address: "الكويت، الشامية",
    p_notes: null,
    p_items: [{ product_id: 2, quantity: 1 }],
    p_token_hash: sha256Hex(token2),
  });
  assert.equal(c2.status, 200);
  assert.equal(c2.data[0].order_id, orderId1, "Retry must reuse the same order_id");
  const challengeId2 = c2.data[0].challenge_id;
  assert.notEqual(challengeId2, challengeId1);

  // Challenge 1 is now expired -> must be rejected even with the correct token1
  const redeemExpired = await serviceRpc("complete_guest_verification", {
    p_challenge_id: challengeId1,
    p_token_hash: sha256Hex(token1),
    p_session_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
  });
  assert.equal(redeemExpired.status, 200);
  assert.equal(redeemExpired.data[0].verified, false, "Expired challenge 1 must fail");

  // 5 wrong attempts on Challenge 2 -> must lock out even the valid token2 on attempt 6
  for (let i = 0; i < 5; i++) {
    const wrong = await serviceRpc("complete_guest_verification", {
      p_challenge_id: challengeId2,
      p_token_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
      p_session_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
    });
    assert.equal(wrong.status, 200);
    assert.equal(wrong.data[0].verified, false);
  }
  const sixthValidAttempt = await serviceRpc("complete_guest_verification", {
    p_challenge_id: challengeId2,
    p_token_hash: sha256Hex(token2),
    p_session_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
  });
  assert.equal(sixthValidAttempt.status, 200);
  assert.equal(sixthValidAttempt.data[0].verified, false, "6th attempt after 5 failures must be locked out");

  // Challenge 3 (3rd within 1 hour, still within limit of 3) succeeds once, then replay is rejected
  const c3 = await serviceRpc("create_guest_demo_order", {
    p_request_key: requestKey,
    p_customer_name: "ضيفة تحدي",
    p_customer_email: email,
    p_phone: "99112233",
    p_delivery_address: "الكويت، الشامية",
    p_notes: null,
    p_items: [{ product_id: 2, quantity: 1 }],
    p_token_hash: sha256Hex(token3),
  });
  assert.equal(c3.status, 200);
  const challengeId3 = c3.data[0].challenge_id;

  const firstRedeem = await serviceRpc("complete_guest_verification", {
    p_challenge_id: challengeId3,
    p_token_hash: sha256Hex(token3),
    p_session_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
  });
  assert.equal(firstRedeem.status, 200);
  assert.equal(firstRedeem.data[0].verified, true);

  const replayRedeem = await serviceRpc("complete_guest_verification", {
    p_challenge_id: challengeId3,
    p_token_hash: sha256Hex(token3),
    p_session_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
  });
  assert.equal(replayRedeem.status, 200);
  assert.equal(replayRedeem.data[0].verified, false, "Replaying a consumed token must fail");
});

testDb("concurrent requests with the same request_key never create duplicate orders", async () => {
  const runId = crypto.randomBytes(4).toString("hex");
  const sharedRequestKey = crypto.randomUUID();
  const email = `concurrent-${runId}@example.test`;

  const [r1, r2] = await Promise.all([
    serviceRpc("create_guest_demo_order", {
      p_request_key: sharedRequestKey,
      p_customer_name: "ضيفة متزامنة",
      p_customer_email: email,
      p_phone: "99445566",
      p_delivery_address: "الكويت، الدسمة",
      p_notes: null,
      p_items: [{ product_id: 3, quantity: 1 }],
      p_token_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
    }),
    serviceRpc("create_guest_demo_order", {
      p_request_key: sharedRequestKey,
      p_customer_name: "ضيفة متزامنة",
      p_customer_email: email,
      p_phone: "99445566",
      p_delivery_address: "الكويت، الدسمة",
      p_notes: null,
      p_items: [{ product_id: 3, quantity: 1 }],
      p_token_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
    }),
  ]);

  assert.equal(r1.status, 200, `Concurrent request 1 failed: ${JSON.stringify(r1.data)}`);
  assert.equal(r2.status, 200, `Concurrent request 2 failed: ${JSON.stringify(r2.data)}`);
  assert.equal(
    r1.data[0].order_id,
    r2.data[0].order_id,
    "Both concurrent calls with the same request_key must resolve to one single order_id",
  );
});

testDb("unavailable products (available = false) must be rejected when creating a guest order", async () => {
  const runId = crypto.randomBytes(4).toString("hex");
  // Check product 1 availability via read-only REST GET
  const prodRes = await fetch(`${SUPABASE_URL}/rest/v1/products?id=eq.1&select=id,available`, {
    headers: serviceHeaders(),
  });
  const prodRows = await prodRes.json();
  assert.equal(prodRows.length, 1);

  if (prodRows[0].available === false) {
    const attempt = await serviceRpc("create_guest_demo_order", {
      p_request_key: crypto.randomUUID(),
      p_customer_name: "ضيفة منتج غير متاح",
      p_customer_email: `unavail-${runId}@example.test`,
      p_phone: "99667788",
      p_delivery_address: "الكويت، مشرف",
      p_notes: null,
      p_items: [{ product_id: 1, quantity: 1 }],
      p_token_hash: sha256Hex(crypto.randomBytes(32).toString("hex")),
    });
    assert.equal(
      attempt.status,
      400,
      `Expected unavailable product (available=false) to be rejected with 400, got ${attempt.status}`,
    );
  }
});
