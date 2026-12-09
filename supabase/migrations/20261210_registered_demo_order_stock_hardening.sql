-- Draft corrective migration for registered-customer demo orders.
-- Review and apply to ELIXIR Guest Test only after explicit approval.
-- This migration does not modify guest-order functions or guest-order tables.
--
-- Existing products receive stock_quantity = 0. No stock is inferred from
-- available, and no existing product is made available by this migration.
-- Demo order submission validates stock but does not decrement/reserve it.

begin;

alter table public.products
  add column stock_quantity integer not null default 0
  constraint products_stock_quantity_nonnegative check (stock_quantity >= 0);

comment on column public.products.stock_quantity is
  'Units available for database validation of demo order quantities; demo orders do not decrement this value.';

create or replace function public.create_demo_order(
  p_customer_name text,
  p_phone text,
  p_delivery_address text,
  p_notes text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_order_id uuid;
  v_item_count integer;
  v_matching_count integer := 0;
  v_subtotal numeric(12,3) := 0;
  v_product record;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if v_email is null or length(trim(v_email)) = 0 then
    raise exception 'Account email is required';
  end if;
  if p_customer_name is null or length(trim(p_customer_name)) < 2 or length(trim(p_customer_name)) > 100 then
    raise exception 'Enter a valid customer name';
  end if;
  if p_phone is null or length(trim(p_phone)) < 7 or length(trim(p_phone)) > 32 then
    raise exception 'Enter a valid phone number';
  end if;
  if p_delivery_address is null or length(trim(p_delivery_address)) < 5 or length(trim(p_delivery_address)) > 500 then
    raise exception 'Enter a valid delivery address';
  end if;
  if p_notes is not null and length(p_notes) > 1000 then
    raise exception 'Order notes are too long';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Order items must be an array';
  end if;

  select count(*) into v_item_count
  from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer);
  if v_item_count < 1 or v_item_count > 6 then
    raise exception 'Order must contain between one and six products';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
    where item.product_id is null
       or item.quantity is null
       or item.quantity not between 1 and 10
  ) then
    raise exception 'Order quantities must be between one and ten';
  end if;
  if exists (
    select item.product_id
    from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
    group by item.product_id
    having count(*) > 1
  ) then
    raise exception 'Duplicate products are not allowed';
  end if;

  -- Lock product rows in a stable order while validating database-owned
  -- availability, stock, currency, and price. This prevents product updates
  -- from changing those values between validation and the order snapshot.
  for v_product in
    select
      product.id,
      product.price,
      product.currency,
      product.available,
      product.stock_quantity,
      item.quantity
    from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
    join public.products as product on product.id = item.product_id
    order by product.id
    for share of product
  loop
    v_matching_count := v_matching_count + 1;

    if v_product.available is not true
       or v_product.stock_quantity < v_product.quantity then
      raise exception 'One or more products are unavailable or exceed stock';
    end if;
    if v_product.currency <> 'KWD' or v_product.price < 0 then
      raise exception 'One or more products have an invalid price or currency';
    end if;

    v_subtotal := v_subtotal + (v_product.price * v_product.quantity);
  end loop;

  if v_matching_count <> v_item_count then
    raise exception 'One or more products do not exist';
  end if;

  -- All product, availability, stock, and price checks finish before either
  -- order table is written. Any later exception rolls the function call back
  -- as one PostgreSQL transaction.
  insert into public.orders (
    user_id, currency, subtotal, shipping_total, total,
    customer_name, customer_email, phone, delivery_address, notes
  ) values (
    v_user_id, 'KWD', v_subtotal, 0, v_subtotal,
    trim(p_customer_name), lower(trim(v_email)), trim(p_phone),
    trim(p_delivery_address), nullif(trim(coalesce(p_notes, '')), '')
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, product_id, product_name_ar, image_path, unit_price, quantity
  )
  select
    v_order_id,
    product.id,
    product.name_ar,
    product.image_path,
    product.price,
    item.quantity
  from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
  join public.products as product on product.id = item.product_id;

  return v_order_id;
end;
$function$;

-- Preserve the existing registered-customer RPC contract and its role access.
alter function public.create_demo_order(text, text, text, text, jsonb) owner to postgres;
revoke all on function public.create_demo_order(text, text, text, text, jsonb) from public, anon;
grant execute on function public.create_demo_order(text, text, text, text, jsonb) to authenticated, service_role;

commit;
