import test from "node:test";
import assert from "node:assert/strict";
import {
  directionForLanguage,
  formatKwdValue,
  formatProductCount,
  localizedValue,
  normalizeLanguage,
  readStoredLanguage,
  translateText,
  writeStoredLanguage,
} from "./i18n.ts";

test("language selection reads, normalizes, and persists safely", () => {
  const values = new Map([
    ["elixir-language", "en"],
    ["elixir-shopping-bag-kwd-v1", '[{"productId":3,"quantity":2}]'],
    ["elixir-wishlist-v1", "[3,5]"],
    ["sb-mkzemslipcyhjlkahooo-auth-token", "existing-session"],
  ]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  assert.equal(readStoredLanguage(storage), "en");
  assert.equal(normalizeLanguage("unsupported"), "ar");
  writeStoredLanguage(storage, "ar");
  assert.equal(readStoredLanguage(storage), "ar");
  assert.equal(values.get("elixir-shopping-bag-kwd-v1"), '[{"productId":3,"quantity":2}]');
  assert.equal(values.get("elixir-wishlist-v1"), "[3,5]");
  assert.equal(values.get("sb-mkzemslipcyhjlkahooo-auth-token"), "existing-session");
});

test("RTL and LTR direction follow the selected language", () => {
  assert.equal(directionForLanguage("ar"), "rtl");
  assert.equal(directionForLanguage("en"), "ltr");
});

test("English product fields fall back to the existing Arabic value", () => {
  assert.equal(localizedValue("Hydrating Serum", "سيروم الترطيب", "en"), "Hydrating Serum");
  assert.equal(localizedValue("  ", "سيروم الترطيب", "en"), "سيروم الترطيب");
  assert.equal(localizedValue(null, "سيروم الترطيب", "en"), "سيروم الترطيب");
  assert.equal(localizedValue("Hydrating Serum", "سيروم الترطيب", "ar"), "سيروم الترطيب");
});

test("customer-facing strings and product counts use the chosen language", () => {
  assert.equal(translateText("حسابي", "en"), "Account");
  assert.equal(translateText("حسابي", "ar"), "حسابي");
  assert.equal(translateText("Invalid login credentials", "ar"), "بيانات تسجيل الدخول غير صحيحة.");
  assert.equal(formatProductCount(1, "en"), "1 product");
  assert.equal(formatProductCount(3, "en"), "3 products");
  assert.equal(formatProductCount(3, "ar"), "3 منتجات");
});

test("KWD amounts retain the currency in both locales", () => {
  assert.match(formatKwdValue(12.345, "en"), /KWD|KD/);
  assert.match(formatKwdValue(12.345, "ar"), /د\.ك|KWD|KD/);
});

test("storage failures fall back without throwing", () => {
  const blocked = {
    getItem() { throw new Error("storage disabled"); },
    setItem() { throw new Error("storage disabled"); },
  };
  assert.equal(readStoredLanguage(blocked), "ar");
  assert.doesNotThrow(() => writeStoredLanguage(blocked, "en"));
});
