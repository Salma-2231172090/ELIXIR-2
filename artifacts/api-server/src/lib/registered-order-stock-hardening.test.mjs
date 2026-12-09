import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migrationPath = new URL(
  "../../../../supabase/migrations/20261210_registered_demo_order_stock_hardening.sql",
  import.meta.url,
);
const integrationPath = new URL(
  "../../../../supabase/tests/registered_demo_order_stock_hardening.test.sql",
  import.meta.url,
);

test("registered order migration preserves authenticated identity and safe function settings", async () => {
  const sql = await readFile(migrationPath, "utf8");
  const signature = sql.slice(
    sql.indexOf("create or replace function public.create_demo_order"),
    sql.indexOf("returns uuid", sql.indexOf("create or replace function public.create_demo_order")),
  );
  assert.doesNotMatch(signature, /p_user_id/i);
  assert.match(sql, /v_user_id uuid := auth\.uid\(\)/);
  assert.match(sql, /v_email text := auth\.jwt\(\)\s*->>\s*'email'/);
  assert.match(sql, /if v_user_id is null then[\s\S]*Authentication required/);
  assert.match(sql, /user_id,\s*currency,\s*subtotal/);
  assert.match(sql, /values \(\s*v_user_id,/);
  assert.match(sql, /lower\(trim\(v_email\)\)/);
  assert.match(sql, /SECURITY DEFINER/i);
  assert.match(sql, /set search_path to ''/i);
  assert.match(sql, /owner to postgres/i);
  assert.match(sql, /revoke all on function public\.create_demo_order[\s\S]*from public, anon/i);
  assert.match(sql, /grant execute on function public\.create_demo_order[\s\S]*to authenticated, service_role/i);
  assert.doesNotMatch(sql, /grant execute on function public\.create_demo_order[\s\S]*to anon/i);
  assert.doesNotMatch(sql, /create policy|drop policy|alter table public\.orders/i);
});

test("registered order migration derives prices and checks database availability and stock before inserts", async () => {
  const sql = await readFile(migrationPath, "utf8");
  const validationStart = sql.indexOf("for v_product in");
  const firstOrderInsert = sql.indexOf("insert into public.orders");
  assert.ok(validationStart >= 0 && firstOrderInsert > validationStart);
  const validation = sql.slice(validationStart, firstOrderInsert);
  assert.match(sql, /add column stock_quantity integer not null default 0/i);
  assert.match(validation, /product\.available/);
  assert.match(validation, /product\.stock_quantity/);
  assert.match(validation, /v_product\.price\s*\*\s*v_product\.quantity/);
  assert.match(validation, /for share of product/i);
  assert.match(validation, /v_matching_count <> v_item_count/);
  assert.doesNotMatch(sql, /set stock_quantity\s*=/i);
  assert.match(sql, /product\.price,\s*item\.quantity/);
});

test("registered order migration validates all items before writing either order table", async () => {
  const sql = await readFile(migrationPath, "utf8");
  const firstOrderInsert = sql.indexOf("insert into public.orders");
  const secondOrderInsert = sql.indexOf("insert into public.order_items");
  assert.ok(firstOrderInsert > sql.indexOf("v_matching_count <> v_item_count"));
  assert.ok(secondOrderInsert > firstOrderInsert);
  assert.match(sql, /All product, availability, stock, and price checks finish before/);
  assert.match(sql, /Any later exception rolls the function call back/);
});

test("SQL integration test covers success, unavailable/missing products, atomicity, and owner identity", async () => {
  const sqlTest = await readFile(integrationPath, "utf8");
  assert.match(sqlTest, /create_demo_order/);
  assert.match(sqlTest, /available = false/);
  assert.match(sqlTest, /quantity.*stock|stock.*quantity/i);
  assert.match(sqlTest, /v_missing_product/);
  assert.match(sqlTest, /no partial order\/item writes/i);
  assert.match(sqlTest, /user_id = v_user_id/);
  assert.match(sqlTest, /v_other_user_id/);
  assert.match(sqlTest, /rollback;/i);
  assert.match(sqlTest, /will not create an account/i);
});
