import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  addFavorite,
  loadFavoriteIds,
  parseFavoriteIds,
  removeFavorite,
  visibleFavoriteIds,
} from "./favorites.ts";

const migrationPath = new URL(
  "../../../../supabase/migrations/20261210104312_user_favorites.sql",
  import.meta.url,
);
const rlsTestPath = new URL(
  "../../../../supabase/tests/user_favorites_rls.test.sql",
  import.meta.url,
);

function createClient(result = { data: [], error: null }) {
  const calls = [];
  const builder = {
    select(columns) {
      calls.push(["select", columns]);
      return this;
    },
    insert(row) {
      calls.push(["insert", row]);
      return this;
    },
    delete() {
      calls.push(["delete"]);
      return this;
    },
    eq(column, value) {
      calls.push(["eq", column, value]);
      return this;
    },
    order(column, options) {
      calls.push(["order", column, options]);
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return {
    calls,
    client: {
      from(table) {
        calls.push(["from", table]);
        return builder;
      },
    },
  };
}

test("local guest favorites parsing rejects malformed IDs and duplicates", () => {
  assert.deepEqual(parseFavoriteIds([1, 1, 2, "3", null, -1.5]), [1, 2]);
  assert.deepEqual(parseFavoriteIds({ product_id: 1 }), []);
});

test("favorite state never exposes one account's list to a different account", () => {
  const accountA = { userId: "account-a", ids: [3, 8] };
  assert.deepEqual(visibleFavoriteIds(false, "account-b", accountA, [2]), []);
  assert.deepEqual(visibleFavoriteIds(true, null, accountA, [2]), []);
  assert.deepEqual(visibleFavoriteIds(false, null, accountA, [2]), [2]);
  assert.deepEqual(visibleFavoriteIds(false, "account-a", accountA, [2]), [3, 8]);
});

test("registered favorites are read only for the requested account", async () => {
  const mock = createClient({
    data: [{ product_id: 4 }, { product_id: 4 }, { product_id: 6 }],
    error: null,
  });

  assert.deepEqual(await loadFavoriteIds(mock.client, "account-a"), [4, 6]);
  assert.deepEqual(mock.calls, [
    ["from", "favorites"],
    ["select", "product_id"],
    ["eq", "user_id", "account-a"],
    ["order", "created_at", { ascending: true }],
  ]);
});

test("adding a favorite uses the authenticated account ID and tolerates duplicates", async () => {
  const mock = createClient({ data: null, error: null });
  await addFavorite(mock.client, "account-a", 9);
  assert.deepEqual(mock.calls, [
    ["from", "favorites"],
    ["insert", { user_id: "account-a", product_id: 9 }],
  ]);

  const duplicate = createClient({
    data: null,
    error: { code: "23505", message: "duplicate key" },
  });
  await assert.doesNotReject(() => addFavorite(duplicate.client, "account-a", 9));
});

test("removing a favorite scopes the delete to both account and product", async () => {
  const mock = createClient({ data: null, error: null });
  await removeFavorite(mock.client, "account-a", 9);
  assert.deepEqual(mock.calls, [
    ["from", "favorites"],
    ["delete"],
    ["eq", "user_id", "account-a"],
    ["eq", "product_id", 9],
  ]);
});

test("database errors are surfaced instead of reporting success", async () => {
  const mock = createClient({
    data: null,
    error: { code: "42501", message: "row-level security denied" },
  });
  await assert.rejects(
    () => addFavorite(mock.client, "account-a", 9),
    (error) => error?.message === "row-level security denied",
  );
});

test("migration defines owner-only read, insert, delete, and no update policy", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.match(sql, /create table public\.favorites/i);
  assert.match(sql, /user_id uuid not null references auth\.users\(id\) on delete cascade/i);
  assert.match(sql, /product_id integer not null references public\.products\(id\) on delete cascade/i);
  assert.match(sql, /primary key \(user_id, product_id\)/i);
  assert.match(sql, /alter table public\.favorites enable row level security/i);
  assert.match(sql, /revoke all on table public\.favorites from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert, delete on table public\.favorites to authenticated/i);
  assert.equal((sql.match(/auth\.uid\(\)/g) ?? []).length, 3);
  assert.doesNotMatch(sql, /for update|grant update/i);
  assert.doesNotMatch(sql, /drop table|truncate|delete from/i);
});

test("manual RLS integration test covers two-account and anon isolation", async () => {
  const sql = await readFile(rlsTestPath, "utf8");
  assert.match(sql, /set local role authenticated/i);
  assert.match(sql, /set local role anon/i);
  assert.match(sql, /request\.jwt\.claim\.sub/i);
  assert.match(sql, /second account cannot see the first account''s row/i);
  assert.match(sql, /anon write was allowed/i);
  assert.match(sql, /forged user_id/i);
  assert.match(sql, /rollback;/i);
  assert.match(sql, /will not create accounts/i);
});
