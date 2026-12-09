-- Guest checkout tables and server-only functions.
-- Apply to the ELIXIR Guest Test project first. Do not apply to the existing
-- ELIXIR project until the test results and production rollout are approved.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

create table private.guest_orders (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  status text not null default 'pending_email_verification'
    check (status in ('pending_email_verification', 'demo_submitted')),
  currency character(3) not null default 'KWD' check (currency = 'KWD'),
  subtotal numeric(12,3) not null check (subtotal >= 0),
  shipping_total numeric(12,3) not null default 0 check (shipping_total >= 0),
  total numeric(12,3) not null check (total = subtotal + shipping_total),
  customer_name text not null,
  customer_email text not null,
  phone text not null,
  delivery_address text not null,
  notes text,
  email_verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index guest_orders_email_created_idx
  on private.guest_orders (lower(customer_email), created_at desc);

create table private.guest_order_items (
  id uuid primary key default gen_random_uuid(),
  guest_order_id uuid not null references private.guest_orders(id) on delete cascade,
  product_id integer not null references public.products(id),
  product_name_ar text not null,
  image_path text not null,
  unit_price numeric(12,3) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 10),
  line_total numeric generated always as (unit_price * quantity::numeric) stored
);

create index guest_order_items_order_idx
  on private.guest_order_items (guest_order_id);

create table private.guest_email_challenges (
  id uuid primary key default gen_random_uuid(),
  guest_order_id uuid not null references private.guest_orders(id) on delete cascade,
  email_normalized text not null,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count between 0 and 5)
);

create index guest_challenges_email_created_idx
  on private.guest_email_challenges (email_normalized, created_at desc);

create table private.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  email_normalized text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create index guest_sessions_email_active_idx
  on private.guest_sessions (email_normalized, expires_at)
  where revoked_at is null;

alter table private.guest_orders enable row level security;
alter table private.guest_order_items enable row level security;
alter table private.guest_email_challenges enable row level security;
alter table private.guest_sessions enable row level security;

revoke all on all tables in schema private from public, anon, authenticated, service_role;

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

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_email, 0));
  select count(*) into v_email_challenges
  from private.guest_email_challenges
  where email_normalized = v_email
    and created_at > now() - interval '1 hour';
  if v_email_challenges >= 3 then
    raise exception using message = 'Guest email rate limit exceeded', errcode = 'P0001';
  end if;

  select count(*), coalesce(sum(product.price * item.quantity), 0)::numeric(12,3)
    into v_matching_count, v_subtotal
  from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
  join public.products as product on product.id = item.product_id
  where product.currency = 'KWD' and product.price >= 0;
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
    join public.products as product on product.id = item.product_id;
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

  update private.guest_email_challenges
     set consumed_at = now()
   where id = p_challenge_id;

  update private.guest_orders
     set status = 'demo_submitted', email_verified_at = now()
   where id = v_challenge.guest_order_id
     and lower(customer_email) = v_challenge.email_normalized
     and status = 'pending_email_verification';

  if not found then
    return query select false, null::uuid;
    return;
  end if;

  insert into private.guest_sessions (token_hash, email_normalized, expires_at)
  values (p_session_hash, v_challenge.email_normalized, now() + interval '7 days');

  return query select true, v_challenge.guest_order_id;
end;
$function$;

create or replace function public.list_guest_orders(p_session_hash text)
returns table(session_valid boolean, orders jsonb)
language sql
security definer
set search_path to ''
as $function$
  select
    exists (
      select 1 from private.guest_sessions s
      where s.token_hash = p_session_hash
        and s.revoked_at is null
        and s.expires_at > now()
    ) as session_valid,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', g.id,
          'status', g.status,
          'currency', g.currency,
          'subtotal', g.subtotal,
          'shipping_total', g.shipping_total,
          'total', g.total,
          'customer_name', g.customer_name,
          'customer_email', g.customer_email,
          'phone', g.phone,
          'delivery_address', g.delivery_address,
          'notes', g.notes,
          'created_at', g.created_at,
          'order_items', (
            select coalesce(jsonb_agg(
              jsonb_build_object(
                'id', i.id,
                'product_id', i.product_id,
                'product_name_ar', i.product_name_ar,
                'image_path', i.image_path,
                'unit_price', i.unit_price,
                'quantity', i.quantity,
                'line_total', i.line_total
              ) order by i.id
            ), '[]'::jsonb)
            from private.guest_order_items i
            where i.guest_order_id = g.id
          )
        ) order by g.created_at desc
      )
      from private.guest_sessions s
      join private.guest_orders g
        on lower(g.customer_email) = s.email_normalized
       and g.status = 'demo_submitted'
       and g.email_verified_at is not null
      where s.token_hash = p_session_hash
        and s.revoked_at is null
        and s.expires_at > now()
    ), '[]'::jsonb) as orders;
$function$;

create or replace function public.get_guest_order(p_session_hash text, p_order_id uuid)
returns table(session_valid boolean, order_data jsonb)
language sql
security definer
set search_path to ''
as $function$
  select
    exists (
      select 1 from private.guest_sessions s
      where s.token_hash = p_session_hash
        and s.revoked_at is null
        and s.expires_at > now()
    ) as session_valid,
    (
      select jsonb_build_object(
        'id', g.id,
        'status', g.status,
        'currency', g.currency,
        'subtotal', g.subtotal,
        'shipping_total', g.shipping_total,
        'total', g.total,
        'customer_name', g.customer_name,
        'customer_email', g.customer_email,
        'phone', g.phone,
        'delivery_address', g.delivery_address,
        'notes', g.notes,
        'created_at', g.created_at,
        'order_items', (
          select coalesce(jsonb_agg(
            jsonb_build_object(
              'id', i.id,
              'product_id', i.product_id,
              'product_name_ar', i.product_name_ar,
              'image_path', i.image_path,
              'unit_price', i.unit_price,
              'quantity', i.quantity,
              'line_total', i.line_total
            ) order by i.id
          ), '[]'::jsonb)
          from private.guest_order_items i
          where i.guest_order_id = g.id
        )
      )
      from private.guest_sessions s
      join private.guest_orders g
        on lower(g.customer_email) = s.email_normalized
       and g.status = 'demo_submitted'
       and g.email_verified_at is not null
      where s.token_hash = p_session_hash
        and s.revoked_at is null
        and s.expires_at > now()
        and g.id = p_order_id
    ) as order_data;
$function$;

create or replace function public.revoke_guest_session(p_session_hash text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_updated integer;
begin
  update private.guest_sessions
     set revoked_at = now()
   where token_hash = p_session_hash
     and revoked_at is null;
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$function$;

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
