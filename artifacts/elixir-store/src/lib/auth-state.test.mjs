import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  applyAuthSessionEvent,
  authErrorMessage,
  restoreInitialAuthSession,
  signOutSafely,
} from "./auth-state.ts";
import { translateText } from "./i18n.ts";

test("over_email_send_rate_limit gets a clear Arabic message without inventing a wait duration", () => {
  const message = authErrorMessage(
    {
      code: "over_email_send_rate_limit",
      message: "provider-specific message",
    },
    "fallback",
  );
  assert.match(message, /تجاوز إرسال رسائل تأكيد البريد الحد المسموح/);
  assert.match(message, /انتظري قليلاً قبل إعادة المحاولة/);
  assert.doesNotMatch(message, /\b\d+\s*(دقيقة|ساعة|ثانية)/);
  const english = translateText(message, "en");
  assert.match(english, /Email confirmation messages have reached the current sending limit/);
  assert.match(english, /Please wait before trying again/);
  assert.doesNotMatch(english, /\b\d+\s*(minutes?|hours?|seconds?)/i);
});

test("provider authentication errors use the safe fallback instead of raw details", () => {
  const fallback = "تعذّر تسجيل الدخول. تحققي من البريد الإلكتروني وكلمة المرور ثم حاولي مرة أخرى.";
  const message = authErrorMessage(
    new Error("Invalid login credentials: user does not exist"),
    fallback,
  );

  assert.equal(message, fallback);
  assert.doesNotMatch(message, /Invalid login credentials|does not exist/);
});

test("safe account failure messages are localized without exposing provider errors", () => {
  const fallback = "تعذّر تسجيل الدخول. تحققي من البريد الإلكتروني وكلمة المرور ثم حاولي مرة أخرى.";
  assert.equal(translateText(fallback, "ar"), fallback);
  assert.equal(
    translateText(fallback, "en"),
    "We couldn't sign you in. Check your email and password and try again.",
  );
});

test("signOut promise rejection reports failure and always clears the busy state", async () => {
  const busyStates = [];
  const result = await signOutSafely(
    async () => {
      throw new Error("network rejected");
    },
    (busy) => busyStates.push(busy),
  );

  assert.equal(result.ok, false);
  assert.match(result.error.message, /network rejected/);
  assert.deepEqual(busyStates, [true, false]);
});

test("signOut returned errors report failure and always clear the busy state", async () => {
  const busyStates = [];
  const result = await signOutSafely(
    async () => ({ error: { message: "sign-out rejected" } }),
    (busy) => busyStates.push(busy),
  );

  assert.equal(result.ok, false);
  assert.equal(result.error.message, "sign-out rejected");
  assert.deepEqual(busyStates, [true, false]);
});

test("successful signOut clears the busy state and reports success", async () => {
  const busyStates = [];
  const result = await signOutSafely(
    async () => ({ error: null }),
    (busy) => busyStates.push(busy),
  );

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(busyStates, [true, false]);
});

test("getSession rejection sets an error and always finishes loading", async () => {
  const events = [];
  await restoreInitialAuthSession(
    async () => {
      throw new Error("storage unavailable");
    },
    () => true,
    (session) => events.push(["session", session]),
    (error) => events.push(["error", error.message]),
    () => events.push(["clear-error"]),
    () => events.push(["loading", false]),
  );

  assert.deepEqual(events, [
    ["error", "storage unavailable"],
    ["loading", false],
  ]);
});

test("successful session restoration stores the session and finishes loading", async () => {
  const session = { user: { id: "user-1" } };
  const events = [];
  await restoreInitialAuthSession(
    async () => ({ data: { session }, error: null }),
    () => true,
    (value) => events.push(["session", value]),
    (error) => events.push(["error", error]),
    () => events.push(["clear-error"]),
    () => events.push(["loading", false]),
  );

  assert.deepEqual(events, [
    ["session", session],
    ["clear-error"],
    ["loading", false],
  ]);
});

test("an auth event wins over stale getSession resolution", async () => {
  let shouldApply = true;
  const events = [];
  let resolveRead;
  const pendingRead = new Promise((resolve) => {
    resolveRead = resolve;
  });

  const restore = restoreInitialAuthSession(
    () => pendingRead,
    () => shouldApply,
    (session) => events.push(["session", session]),
    (error) => events.push(["error", error]),
    () => events.push(["clear-error"]),
    () => events.push(["loading", false]),
  );

  const activeSession = { user: { id: "newer-auth-event" } };
  applyAuthSessionEvent(
    activeSession,
    (session) => events.push(["session", session]),
    () => events.push(["clear-error"]),
    () => events.push(["loading", false]),
  );
  shouldApply = false;
  resolveRead({ data: { session: null }, error: null });
  await restore;

  assert.deepEqual(events, [
    ["session", activeSession],
    ["clear-error"],
    ["loading", false],
  ]);
});

test("session-expired auth events clear the user and finish loading", () => {
  const events = [];
  applyAuthSessionEvent(
    null,
    (session) => events.push(["session", session]),
    () => events.push(["clear-error"]),
    () => events.push(["loading", false]),
  );

  assert.deepEqual(events, [
    ["session", null],
    ["clear-error"],
    ["loading", false],
  ]);
});

test("signup and login render success only after Supabase returns without error", async () => {
  const pages = await readFile(new URL("../pages/store-pages.tsx", import.meta.url), "utf8");
  const authContext = await readFile(new URL("./auth-context.tsx", import.meta.url), "utf8");
  const navbar = await readFile(new URL("../components/store-shell.tsx", import.meta.url), "utf8");
  const client = await readFile(new URL("./supabase.ts", import.meta.url), "utf8");

  assert.match(pages, /supabase\.auth\.signUp/);
  assert.match(pages, /AUTH_CONFIRMATION_REDIRECT_URL = "https:\/\/elixir-redesign\.replit\.app"/);
  assert.match(pages, /emailRedirectTo:\s*AUTH_CONFIRMATION_REDIRECT_URL/);
  assert.match(pages, /supabase\.auth\.signInWithPassword/);
  assert.match(pages, /if \(result\.error\) throw result\.error;[\s\S]*تم إنشاء الحساب/);
  assert.match(pages, /authErrorMessage\(err,/);
  assert.match(authContext, /supabase\.auth\.onAuthStateChange/);
  assert.match(client, /persistSession:\s*true/);
  assert.match(client, /autoRefreshToken:\s*true/);
  assert.match(navbar, /user\?\.user_metadata\?\.full_name \|\| user\?\.email/);
});

test("account form provides an email example, password guidance, and accessible visibility toggle", async () => {
  const pages = await readFile(new URL("../pages/store-pages.tsx", import.meta.url), "utf8");

  assert.match(pages, /مثال: name@example\.com/);
  assert.match(pages, /على الأقل ٦ أحرف، وبحد أقصى ٧٢ حرفاً/);
  assert.match(pages, /type=\{showPassword \? "text" : "password"\}/);
  assert.match(pages, /aria-pressed=\{showPassword\}/);
  assert.match(pages, /إظهار كلمة المرور/);
  assert.match(pages, /إخفاء كلمة المرور/);
  assert.match(pages, /تعذّر تسجيل الدخول\. تحققي من البريد الإلكتروني وكلمة المرور ثم حاولي مرة أخرى\./);
});

