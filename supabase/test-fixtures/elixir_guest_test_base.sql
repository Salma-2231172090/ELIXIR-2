-- Test-only baseline for the isolated ELIXIR Guest Test Supabase project.
-- Do not apply this fixture to the existing ELIXIR project.

create table public.products (
  id integer primary key,
  name_ar text not null,
  name_en text,
  product_type text not null,
  category text not null,
  description_ar text not null,
  description_en text,
  price numeric not null,
  currency character(3) not null default 'KWD',
  image_path text not null,
  ingredients_ar text not null,
  ingredients_en text,
  usage_instructions_ar text not null,
  usage_instructions_en text,
  skin_types text[] not null,
  concerns text[] not null,
  available boolean not null default false
);

alter table public.products enable row level security;
create policy products_public_read
  on public.products for select to anon, authenticated
  using (true);
revoke all on public.products from public, anon, authenticated;
grant select on public.products to anon, authenticated;

insert into public.products (
  id, name_ar, name_en, product_type, category, description_ar, description_en,
  price, currency, image_path, ingredients_ar, ingredients_en,
  usage_instructions_ar, usage_instructions_en, skin_types, concerns, available
) values
  (1, 'غسول الصفاء اللطيف', null, 'غسول', 'غسول', 'تنظيف نقي يحفظ توازن البشرة الطبيعي', null,
   8.500, 'KWD', 'elixir-reference-cleanser.png', 'ماء الورد الدمشقي، خلاصة البابونج، ومستخلص الشوفان المهدئ.', null,
   'دلّكي كمية صغيرة على بشرة مبللة صباحاً ومساءً، ثم اشطفيها بماء فاتر.', null,
   array['جافة', 'مختلطة', 'حساسة'], array['جفاف', 'بهتان', 'احمرار'], false),
  (2, 'سيروم الإشراق', null, 'سيروم', 'سيروم', 'لمسة مضيئة تعيد للبشرة نضارتها', null,
   14.750, 'KWD', 'elixir-reference-serum.png', 'فيتامين سي المستقر، حمض الهيالورونيك، وخلاصة الرمان.', null,
   'ضعي ٣ قطرات على بشرة نظيفة، وربّتي بلطف حتى الامتصاص.', null,
   array['مختلطة', 'دهنية', 'عادية'], array['بهتان', 'تصبغات', 'ملمس'], false),
  (3, 'كريم الندى المرطب', null, 'ترطيب', 'ترطيب', 'ترطيب عميق بملمس حريري خفيف', null,
   12.000, 'KWD', 'elixir-reference-cream.png', 'زبدة الشيا، السيراميد النباتي، وزيت بذور التين الشوكي.', null,
   'وزّعي طبقة رقيقة على الوجه والرقبة بعد السيروم صباحاً ومساءً.', null,
   array['جافة', 'عادية', 'حساسة'], array['جفاف', 'شد', 'احمرار'], false),
  (4, 'تونر توازن الورد', null, 'تونر', 'سيروم', 'انتعاش هادئ ومسام أكثر صفاءً', null,
   9.250, 'KWD', 'elixir-reference-toner.png', 'ماء الورد، النياسيناميد بتركيز لطيف، وخلاصة الخيار.', null,
   'يمسح بقطنة أو يربّت باليدين على الوجه بعد التنظيف.', null,
   array['دهنية', 'مختلطة', 'عادية'], array['مسام', 'احمرار', 'بهتان'], false),
  (5, 'بلسم الليل المخملي', null, 'ترطيب', 'ترطيب', 'عناية ليلية غنية توقظ نعومة البشرة', null,
   16.500, 'KWD', 'elixir-storefront-night-balm-original.png', 'زيت اللوز الحلو، سكوالان نباتي، وخلاصة اللبان.', null,
   'استخدميه مساءً كآخر خطوة في روتينك، مع تدليك لطيف بحركات تصاعدية.', null,
   array['جافة', 'عادية'], array['جفاف', 'ملمس', 'شد'], false),
  (6, 'واقي الشمس اليومي', null, 'حماية', 'ترطيب', 'حماية يومية بلمسة ناعمة غير لامعة', null,
   11.500, 'KWD', 'elixir-storefront-sunscreen-original.png', 'فلاتر واسعة الطيف، فيتامين إي، وخلاصة الشاي الأخضر.', null,
   'ضعيه بسخاء قبل التعرض للشمس بـ١٥ دقيقة وجدّديه كل ساعتين.', null,
   array['جافة', 'دهنية', 'مختلطة', 'عادية', 'حساسة'], array['تصبغات', 'بهتان'], false);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  status text not null default 'demo_submitted' check (status = 'demo_submitted'),
  currency character(3) not null default 'KWD' check (currency = 'KWD'),
  subtotal numeric(12,3) not null check (subtotal >= 0),
  shipping_total numeric(12,3) not null default 0 check (shipping_total >= 0),
  total numeric(12,3) not null,
  customer_name text not null,
  customer_email text not null,
  phone text not null,
  delivery_address text not null,
  notes text,
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  product_id integer not null references public.products(id),
  product_name_ar text not null,
  image_path text not null,
  unit_price numeric(12,3) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 10),
  line_total numeric generated always as (unit_price * quantity::numeric) stored
);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
create policy orders_select_own
  on public.orders for select to authenticated
  using (user_id = (select auth.uid()));
create policy order_items_select_own
  on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders
    where orders.id = order_items.order_id
      and orders.user_id = (select auth.uid())
  ));
revoke all on public.orders, public.order_items from public, anon, authenticated;
grant select on public.orders, public.order_items to authenticated;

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
  v_matching_count integer;
  v_subtotal numeric(12,3);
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

  select count(*), coalesce(sum(product.price * item.quantity), 0)::numeric(12,3)
    into v_matching_count, v_subtotal
  from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
  join public.products as product on product.id = item.product_id
  where product.currency = 'KWD' and product.price >= 0;
  if v_matching_count <> v_item_count then
    raise exception 'One or more products are not available for demo orders';
  end if;

  insert into public.orders (
    user_id, currency, subtotal, shipping_total, total,
    customer_name, customer_email, phone, delivery_address, notes
  ) values (
    v_user_id, 'KWD', v_subtotal, 0, v_subtotal,
    trim(p_customer_name), lower(trim(v_email)), trim(p_phone), trim(p_delivery_address), nullif(trim(coalesce(p_notes, '')), '')
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, product_id, product_name_ar, image_path, unit_price, quantity
  )
  select v_order_id, product.id, product.name_ar, product.image_path, product.price, item.quantity
  from jsonb_to_recordset(p_items) as item(product_id integer, quantity integer)
  join public.products as product on product.id = item.product_id;

  return v_order_id;
end;
$function$;

revoke all on function public.create_demo_order(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_demo_order(text, text, text, text, jsonb) to authenticated;
