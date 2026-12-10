-- Persist registered-customer favorites.
-- Additive migration: does not recreate or remove products, orders, or existing data.

create table public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id integer not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_pkey primary key (user_id, product_id)
);

alter table public.favorites enable row level security;

revoke all on table public.favorites from public, anon, authenticated;
grant select, insert, delete on table public.favorites to authenticated;

create policy favorites_select_own
  on public.favorites
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy favorites_insert_own
  on public.favorites
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy favorites_delete_own
  on public.favorites
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
