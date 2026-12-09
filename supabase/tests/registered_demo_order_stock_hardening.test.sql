-- Manual integration test for 20261210_registered_demo_order_stock_hardening.sql.
-- Run only against an isolated test project after the migration has been applied.
-- Requires at least one existing auth.users row and two public.products rows.
-- The test deliberately changes product rows and creates orders inside one
-- transaction, then rolls the entire transaction back. Do not remove ROLLBACK.

begin;

do $test$
declare
  v_user_id uuid;
  v_email text;
  v_other_user_id uuid := gen_random_uuid();
  v_product_a integer;
  v_product_b integer;
  v_missing_product integer := 2147483647;
  v_order_id uuid;
  v_before_orders bigint;
  v_before_items bigint;
  v_after_orders bigint;
  v_after_items bigint;
begin
  select u.id, u.email
    into v_user_id, v_email
  from auth.users as u
  where u.email is not null
  order by u.created_at
  limit 1;

  if v_user_id is null or v_email is null then
    raise exception 'Test requires an existing auth.users row; it will not create an account';
  end if;

  select id into v_product_a from public.products order by id limit 1;
  select id into v_product_b from public.products where id <> v_product_a order by id limit 1;
  if v_product_a is null or v_product_b is null then
    raise exception 'Test requires two existing products; it will not create products';
  end if;

  -- Temporary test fixtures. The transaction-level ROLLBACK restores these.
  update public.products
     set available = true, stock_quantity = 20
   where id in (v_product_a, v_product_b);

  perform set_config('request.jwt.claim.sub', v_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_user_id,
      'email', v_email,
      'role', 'authenticated'
    )::text,
    true
  );

  -- Success: both products are available and stock is sufficient. A forged
  -- user_id included in item JSON must be ignored; ownership comes from auth.uid().
  v_order_id := public.create_demo_order(
    'اختبار طلب مسجل',
    '99112233',
    'عنوان اختبار، الكويت',
    null,
    jsonb_build_array(
      jsonb_build_object('product_id', v_product_a, 'quantity', 2, 'user_id', v_other_user_id, 'unit_price', 0.001),
      jsonb_build_object('product_id', v_product_b, 'quantity', 1, 'user_id', v_other_user_id, 'unit_price', 0.001)
    )
  );

  if not exists (
    select 1 from public.orders
    where id = v_order_id
      and user_id = v_user_id
      and lower(customer_email) = lower(v_email)
  ) then
    raise exception 'Success/ownership test failed: order is not linked to auth.uid()';
  end if;
  if (select count(*) from public.order_items where order_id = v_order_id) <> 2 then
    raise exception 'Success test failed: expected exactly two order items';
  end if;
  if exists (
    select 1
    from public.order_items as item
    join public.products as product on product.id = item.product_id
    where item.order_id = v_order_id
      and (item.unit_price <> product.price or item.quantity not in (1, 2))
  ) then
    raise exception 'Success test failed: item price or quantity snapshot is invalid';
  end if;
  if exists (
    select 1
    from public.orders as order_row
    where order_row.id = v_order_id
      and order_row.subtotal <> (
        select sum(item.unit_price * item.quantity)
        from public.order_items as item
        where item.order_id = v_order_id
      )
  ) then
    raise exception 'Success test failed: subtotal does not use database prices';
  end if;

  -- Stock insufficiency: request quantity 2 while the database has only 1.
  update public.products
     set available = true, stock_quantity = 1
   where id = v_product_a;
  select count(*) into v_before_orders from public.orders;
  select count(*) into v_before_items from public.order_items;
  begin
    perform public.create_demo_order(
      'اختبار كمية تتجاوز المخزون',
      '99112233',
      'عنوان اختبار، الكويت',
      null,
      jsonb_build_array(jsonb_build_object('product_id', v_product_a, 'quantity', 2))
    );
    raise exception 'TEST_ASSERTION: quantity above stock was accepted';
  exception
    when others then
      if sqlerrm = 'TEST_ASSERTION: quantity above stock was accepted' then
        raise;
      end if;
  end;
  select count(*) into v_after_orders from public.orders;
  select count(*) into v_after_items from public.order_items;
  if v_after_orders <> v_before_orders or v_after_items <> v_before_items then
    raise exception 'Atomicity test failed: insufficient stock left partial order data';
  end if;

  -- Unavailable product: expect an error and no partial order/item writes.
  update public.products set available = false where id = v_product_b;
  select count(*) into v_before_orders from public.orders;
  select count(*) into v_before_items from public.order_items;
  begin
    perform public.create_demo_order(
      'اختبار منتج غير متاح',
      '99112233',
      'عنوان اختبار، الكويت',
      null,
      jsonb_build_array(
        jsonb_build_object('product_id', v_product_a, 'quantity', 1),
        jsonb_build_object('product_id', v_product_b, 'quantity', 1)
      )
    );
    raise exception 'TEST_ASSERTION: unavailable product was accepted';
  exception
    when others then
      if sqlerrm = 'TEST_ASSERTION: unavailable product was accepted' then
        raise;
      end if;
  end;
  select count(*) into v_after_orders from public.orders;
  select count(*) into v_after_items from public.order_items;
  if v_after_orders <> v_before_orders or v_after_items <> v_before_items then
    raise exception 'Atomicity test failed: unavailable product left partial order data';
  end if;

  -- Nonexistent product: expect an error and no partial order/item writes.
  select coalesce(max(id), 0) + 1000000 into v_missing_product from public.products;
  if exists (select 1 from public.products where id = v_missing_product) then
    raise exception 'Test could not find an unused product id';
  end if;
  select count(*) into v_before_orders from public.orders;
  select count(*) into v_before_items from public.order_items;
  begin
    perform public.create_demo_order(
      'اختبار منتج غير موجود',
      '99112233',
      'عنوان اختبار، الكويت',
      null,
      jsonb_build_array(
        jsonb_build_object('product_id', v_product_a, 'quantity', 1),
        jsonb_build_object('product_id', v_missing_product, 'quantity', 1)
      )
    );
    raise exception 'TEST_ASSERTION: nonexistent product was accepted';
  exception
    when others then
      if sqlerrm = 'TEST_ASSERTION: nonexistent product was accepted' then
        raise;
      end if;
  end;
  select count(*) into v_after_orders from public.orders;
  select count(*) into v_after_items from public.order_items;
  if v_after_orders <> v_before_orders or v_after_items <> v_before_items then
    raise exception 'Atomicity test failed: nonexistent product left partial order data';
  end if;
end;
$test$;

rollback;
