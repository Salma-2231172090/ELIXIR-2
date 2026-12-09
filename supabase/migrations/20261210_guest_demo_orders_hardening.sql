-- Corrective hardening migration for guest demo orders.
-- Target: ELIXIR Guest Test (uyzwbtybujpinktvvjle) ONLY until approved for production.
-- Do NOT edit the already-applied 20261209_guest_demo_orders.sql migration.
--
-- Fixes included:
-- 1. Enforce public.products.available = true in create_guest_demo_order.
-- 2. Serialize concurrent retries on the same request_key via advisory lock to
--    prevent unique_violation races and duplicate order creation.
-- 3. Keep complete_guest_verification atomic so consumed_at is never set when
--    the order update fails, and expire any other unconsumed challenges for the
--    same order on verification.
-- 4. Explicitly enforce postgres ownership and server-only EXECUTE grants on
--    all 5 SECURITY DEFINER functions without exposing private.* to clients.

create or replace function public.create_guest_demo_order(
  p_request_key uuid,
  p_customer_name text,
  p_customer_email text,
  p_phone text,
  p_delivery_address text,
  p_notes text,
  p_items jsonb,
  p_token_hash text
)
returns table(order_id uuid, challenge_id uuid, challenge_expires_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_email text := lower(trim(coalesce(p_customer_email, '')));
  v_order_id uuid;
  v_existing_email text;
  v_existing_status text;
  v_item_count integer;
  v_matching_count integer;
  v_email_challenges integer;
  v_subtotal numeric(12,3);
  v_challenge_id uuid;
  v_expires_at timestamptz := now() + interval '15 minutes';
begin
  if p_request_key is null then
    raise exception 'A request key is required';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'A valid verification token hash is required';
  end if;
  if p_customer_name is null or length(trim(p_customer_name)) < 2 or length(trim(p_customer_name)) > 100 then
    raise exception 'Enter a valid customer name';
  end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(v_email) > 254 then
    raise exception 'Enter a valid customer email';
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
    select 1 from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
    where item.product_id is null or item.quantity is null or item.quantity not between 1 and 10
  ) then
    raise exception 'Order quantities must be between one and ten';
  end if;
  if exists (
    select item.product_id
    from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
    group by item.product_id having count(*) > 1
  ) then
    raise exception 'Duplicate products are not allowed';
  end if;

  -- Acquire transaction-scoped locks in a fixed order (email first, then request_key)
  -- to prevent both email rate-limit races and concurrent request_key duplicate inserts.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_email, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text, 1));

  select count(*) into v_email_challenges
  from private.guest_email_challenges
  where email_normalized = v_email
    and created_at > now() - interval '1 hour';
  if v_email_challenges >= 3 then
    raise exception using message = 'Guest email rate limit exceeded', errcode = 'P0001';
  end if;

  -- Enforce real availability (product.available is true) alongside KWD currency.
  select count(*), coalesce(sum(product.price * item.quantity), 0)::numeric(12,3)
    into v_matching_count, v_subtotal
  from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
  join public.products as product on product.id = item.product_id
  where product.currency = 'KWD'
    and product.price >= 0
    and product.available is true;
  if v_matching_count <> v_item_count then
    raise exception 'One or more products are not available for demo orders';
  end if;

  select g.id, g.customer_email, g.status
    into v_order_id, v_existing_email, v_existing_status
  from private.guest_orders as g
  where g.request_key = p_request_key
  for update;

  if v_order_id is not null then
    if lower(trim(v_existing_email)) <> v_email or v_existing_status <> 'pending_email_verification' then
      raise exception 'This request cannot be retried';
    end if;
    update private.guest_email_challenges
       set expires_at = least(expires_at, now())
     where guest_order_id = v_order_id and consumed_at is null;
  else
    insert into private.guest_orders (
      request_key, currency, subtotal, shipping_total, total,
      customer_name, customer_email, phone, delivery_address, notes
    ) values (
      p_request_key, 'KWD', v_subtotal, 0, v_subtotal,
      trim(p_customer_name), v_email, trim(p_phone), trim(p_delivery_address),
      nullif(trim(coalesce(p_notes, '')), '')
    ) returning id into v_order_id;

    insert into private.guest_order_items (
      guest_order_id, product_id, product_name_ar, image_path, unit_price, quantity
    )
    select v_order_id, product.id, product.name_ar, product.image_path, product.price, item.quantity
    from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
    join public.products as product on product.id = item.product_id
    where product.available is true;
  end if;

  insert into private.guest_email_challenges (
    guest_order_id, email_normalized, token_hash, expires_at
  ) values (
    v_order_id, v_email, p_token_hash, v_expires_at
  ) returning id into v_challenge_id;

  return query select v_order_id, v_challenge_id, v_expires_at;
end;
$function$;

create or replace function public.complete_guest_verification(
  p_challenge_id uuid,
  p_token_hash text,
  p_session_hash text
)
returns table(verified boolean, order_id uuid)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_challenge private.guest_email_challenges%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$' then
    return query select false, null::uuid;
    return;
  end if;

  select * into v_challenge
  from private.guest_email_challenges
  where id = p_challenge_id
  for update;

  if not found
     or v_challenge.consumed_at is not null
     or v_challenge.expires_at <= now()
     or v_challenge.attempt_count >= 5 then
    return query select false, null::uuid;
    return;
  end if;

  update private.guest_email_challenges
     set attempt_count = attempt_count + 1
   where id = p_challenge_id;

  if v_challenge.token_hash <> p_token_hash then
    return query select false, null::uuid;
    return;
  end if;

  -- Update the order BEFORE marking the challenge consumed so a failed order
  -- state check never leaves a challenge consumed without a verified order.
  update private.guest_orders
     set status = 'demo_submitted', email_verified_at = now()
   where id = v_challenge.guest_order_id
     and lower(customer_email) = v_challenge.email_normalized
     and status = 'pending_email_verification';

  if not found then
    return query select false, null::uuid;
    return;
  end if;

  update private.guest_email_challenges
     set consumed_at = now()
   where id = p_challenge_id;

  -- Expire any other unconsumed challenges belonging to the same order.
  update private.guest_email_challenges
     set expires_at = least(expires_at, now())
   where guest_order_id = v_challenge.guest_order_id
     and id <> p_challenge_id
     and consumed_at is null;

  insert into private.guest_sessions (token_hash, email_normalized, expires_at)
  values (p_session_hash, v_challenge.email_normalized, now() + interval '7 days');

  return query select true, v_challenge.guest_order_id;
end;
$function$;

-- Explicitly assert postgres ownership and strict least-privilege grants.
alter function public.create_guest_demo_order(uuid, text, text, text, text, text, jsonb, text) owner to postgres;
alter function public.complete_guest_verification(uuid, text, text) owner to postgres;
alter function public.list_guest_orders(text) owner to postgres;
alter function public.get_guest_order(text, uuid) owner to postgres;
alter function public.revoke_guest_session(text) owner to postgres;

revoke all on schema private from public, anon, authenticated, service_role;
revoke all on all tables in schema private from public, anon, authenticated, service_role;

revoke all on function public.create_guest_demo_order(uuid, text, text, text, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.complete_guest_verification(uuid, text, text) from public, anon, authenticated;
revoke all on function public.list_guest_orders(text) from public, anon, authenticated;
revoke all on function public.get_guest_order(text, uuid) from public, anon, authenticated;
revoke all on function public.revoke_guest_session(text) from public, anon, authenticated;

grant execute on function public.create_guest_demo_order(uuid, text, text, text, text, text, jsonb, text) to service_role;
grant execute on function public.complete_guest_verification(uuid, text, text) to service_role;
grant execute on function public.list_guest_orders(text) to service_role;
grant execute on function public.get_guest_order(text, uuid) to service_role;
grant execute on function public.revoke_guest_session(text) to service_role;
