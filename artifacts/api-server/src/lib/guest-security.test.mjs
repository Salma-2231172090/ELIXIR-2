import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import {
  getTrustedGuestPublicOrigin,
  GUEST_VERIFICATION_RETRY_MESSAGE,
  guestRequestLogProjection,
  isTrustedGuestMutation,
  isTrustedHttpsGuestMutation,
  revokeGuestSessionBeforeClear,
} from "./guest-security.ts";

const allowed = new Set(["https://store.example", "https://preview.example:8443"]);

test("CSRF rejects requests when Origin, Referer, and Sec-Fetch-Site are all absent", () => {
  assert.equal(isTrustedGuestMutation({}, allowed), false);
  assert.equal(
    isTrustedGuestMutation({ secFetchSite: "same-origin" }, allowed),
    false,
  );
});

test("CSRF compares the complete origin against the configured allowlist", () => {
  assert.equal(
    isTrustedGuestMutation({ origin: "https://store.example" }, allowed),
    true,
  );
  assert.equal(
    isTrustedGuestMutation({ origin: "http://store.example" }, allowed),
    false,
  );
  assert.equal(
    isTrustedGuestMutation({ origin: "https://store.example:444" }, allowed),
    false,
  );
  assert.equal(
    isTrustedGuestMutation({ origin: "https://store.example.evil.test" }, allowed),
    false,
  );
  assert.equal(
    isTrustedGuestMutation(
      {
        origin: "https://store.example",
        referer: "https://attacker.example/form",
      },
      allowed,
    ),
    false,
  );
});

test("CSRF accepts only an allowlisted Referer and rejects cross-site fetch metadata", () => {
  assert.equal(
    isTrustedGuestMutation(
      {
        referer: "https://preview.example:8443/checkout",
        secFetchSite: "same-origin",
      },
      allowed,
    ),
    true,
  );
  assert.equal(
    isTrustedGuestMutation(
      { origin: "https://store.example", secFetchSite: "cross-site" },
      allowed,
    ),
    false,
  );
});

test("verification origin must be HTTPS and explicitly allowlisted", () => {
  assert.equal(
    getTrustedGuestPublicOrigin(
      "https://store.example",
      allowed,
    ),
    "https://store.example",
  );
  assert.equal(
    getTrustedGuestPublicOrigin("http://store.example", allowed),
    null,
  );
  assert.equal(
    getTrustedGuestPublicOrigin("https://spoof.example", allowed),
    null,
  );
  assert.equal(getTrustedGuestPublicOrigin("", allowed), null);
});

test("forwarded host/proto values are not used as a proxy trust boundary", async () => {
  const app = await readFile(new URL("../app.ts", import.meta.url), "utf8");
  const routes = await readFile(new URL("../routes/guest-orders.ts", import.meta.url), "utf8");
  assert.match(app, /app\.set\(["']trust proxy["'],\s*false\)/);
  assert.doesNotMatch(routes, /x-forwarded-(?:host|proto)/i);
});

test("request logging omits query strings that could contain verification tokens", () => {
  const token = "sensitive-verification-token";
  const projection = guestRequestLogProjection({
    id: 7,
    method: "POST",
    url: `/api/store/guest/verify?token=${token}`,
  });
  assert.deepEqual(projection, {
    id: 7,
    method: "POST",
    url: "/api/store/guest/verify",
  });
  assert.equal(JSON.stringify(projection).includes(token), false);
});

test("request log serializer does not include body or headers", async () => {
  const app = await readFile(new URL("../app.ts", import.meta.url), "utf8");
  assert.match(app, /guestRequestLogProjection\(req\)/);
  assert.doesNotMatch(app, /body:\s*req\.body|headers:\s*req\.headers/i);
});

test("failed guest session revocation never clears the cookie or reports success", async () => {
  let cookieCleared = false;
  await assert.rejects(
    revokeGuestSessionBeforeClear(
      "opaque-session-token",
      async () => {
        throw new Error("simulated database failure");
      },
      () => {
        cookieCleared = true;
      },
    ),
    /simulated database failure/,
  );
  assert.equal(cookieCleared, false);

  const result = await revokeGuestSessionBeforeClear(
    "opaque-session-token",
    async () => false,
    () => {
      cookieCleared = true;
    },
  );
  assert.equal(result, false);
  assert.equal(cookieCleared, false);
});

test("Resend failure has a retry-safe user message and cannot map to a success result", async () => {
  const lib = await readFile(new URL("./guest-orders.ts", import.meta.url), "utf8");
  assert.match(lib, /if \(!emailSent\)\s*\{\s*throw new GuestOrderError\(503, GUEST_VERIFICATION_RETRY_MESSAGE\)/);
  assert.match(GUEST_VERIFICATION_RETRY_MESSAGE, /لن يُنشأ طلب مكرر/);
  assert.match(GUEST_VERIFICATION_RETRY_MESSAGE, /انتظري ساعة/);
  assert.doesNotMatch(lib, /status:\s*"email_delivery_pending"/);
});

test("verification link uses a fragment and the page removes it before external preconnects", async () => {
  const lib = await readFile(new URL("./guest-orders.ts", import.meta.url), "utf8");
  const html = await readFile(new URL("../../../elixir-store/index.html", import.meta.url), "utf8");
  assert.match(lib, /\/guest-orders#challenge=/);
  assert.doesNotMatch(lib, /\/guest-orders\?challenge=/);
  assert.match(html, /<meta name="referrer" content="no-referrer"/);
  assert.ok(
    html.indexOf("__ELIXIR_GUEST_VERIFY") < html.indexOf("fonts.googleapis.com"),
    "verification token cleanup must run before external font preconnects",
  );
  assert.ok(
    html.indexOf("replaceState") < html.indexOf("fonts.googleapis.com"),
    "the URL must be cleaned before any external preconnect",
  );
  const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(inlineScript, "expected inline verification cleanup script");
  const pageWindow = {
    location: {
      hash: "#challenge=challenge-id&token=secret-token",
      pathname: "/guest-orders",
      search: "",
    },
    history: {
      replaceState(_state, _title, url) {
        this.cleanedUrl = url;
      },
    },
  };
  vm.runInNewContext(inlineScript, {
    window: pageWindow,
    URLSearchParams,
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(pageWindow.__ELIXIR_GUEST_VERIFY)),
    { challengeId: "challenge-id", token: "secret-token" },
  );
  assert.equal(pageWindow.history.cleanedUrl, "/guest-orders");
});

test("hardening migration is additive, serializes request_key, rejects other emails, and preserves retry order data", async () => {
  const sql = await readFile(
    new URL("../../../../supabase/migrations/20261210_guest_demo_orders_hardening.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /product\.available is true/i);
  assert.match(sql, /pg_advisory_xact_lock[\s\S]*p_request_key::text/i);
  assert.match(sql, /lower\(trim\(v_existing_email\)\)\s*<>\s*v_email[\s\S]*This request cannot be retried/i);
  assert.match(sql, /create or replace function public\.create_guest_demo_order/i);
  assert.match(sql, /owner to postgres/i);
  assert.match(sql, /grant execute on function public\.get_guest_order\(text, uuid\) to service_role/i);
  assert.match(sql, /revoke all on all tables in schema private from public, anon, authenticated, service_role/i);
  assert.doesNotMatch(sql, /\bcreate\s+table\b|\bdrop\s+table\b|\btruncate\b|\bdelete\s+from\b/i);

  const retryBranch = sql.match(
    /if v_order_id is not null then([\s\S]*?)\n  else\n    insert into private\.guest_orders/i,
  )?.[1];
  assert.ok(retryBranch, "Expected to find the request_key retry branch");
  assert.doesNotMatch(retryBranch, /update\s+private\.guest_orders|update\s+private\.guest_order_items|delete\s+from/i);
  assert.match(retryBranch, /This request cannot be retried/);
});

