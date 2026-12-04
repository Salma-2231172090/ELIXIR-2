import { test } from "node:test";
import assert from "node:assert/strict";
import { STORE_CURRENCY, requireStoreCurrency, CommerceConfigurationError } from "./elixir-currency.ts";

test("the store currency remains KWD", () => {
  assert.equal(STORE_CURRENCY, "KWD");
  assert.doesNotThrow(() => requireStoreCurrency("KWD"));
});

test("USD and other currencies are rejected, never relabeled as KWD", () => {
  for (const code of ["USD", "EUR", "kwd", ""]) {
    assert.throws(() => requireStoreCurrency(code), CommerceConfigurationError);
  }
});
