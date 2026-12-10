-- Manual RLS integration test for 20261210104312_user_favorites.sql.
-- Run only after the migration is approved and applied to ELIXIR.
-- Requires two existing auth.users rows and two products not already favorited
-- by the first account. It does not create accounts or products.
-- Test favorite rows are created inside this transaction and rolled back.

begin;

do $setup$
declare
  v_user_a uuid;
  v_user_b uuid;
  v_fixture_product integer;
  v_mutation_product integer;
begin
  select id into v_user_a
  from auth.users
  order by created_at, id
  limit 1;

  select id into v_user_b
  from auth.users
  where id <> v_user_a
  order by created_at, id
  limit 1;

  if v_user_a is null or v_user_b is null then
    raise exception 'Test requires two existing auth.users rows; it will not create accounts';
  end if;

  select product.id
    into v_fixture_product
  from public.products as product
  where not exists (
    select 1 from public.favorites as favorite
    where favorite.user_id = v_user_a and favorite.product_id = product.id
  )
  order by product.id
  limit 1;

  select product.id
    into v_mutation_product
  from public.products as product
  where product.id <> v_fixture_product
    and not exists (
      select 1 from public.favorites as favorite
      where favorite.user_id = v_user_a and favorite.product_id = product.id
    )
  order by product.id
  limit 1;

  if v_fixture_product is null or v_mutation_product is null then
    raise exception 'Test requires two products not already favorited by account A';
  end if;

  perform set_config('test.favorites_user_a', v_user_a::text, true);
  perform set_config('test.favorites_user_b', v_user_b::text, true);
  perform set_config('test.favorites_fixture_product', v_fixture_product::text, true);
  perform set_config('test.favorites_mutation_product', v_mutation_product::text, true);

  -- This row is temporary and exists only to test cross-account isolation.
  insert into public.favorites (user_id, product_id)
  values (v_user_a, v_fixture_product);
end;
$setup$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.favorites_user_a'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('test.favorites_user_a'),
    'role', 'authenticated'
  )::text,
  true
);

do $owner_access$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.favorites
  where user_id = current_setting('test.favorites_user_a')::uuid
    and product_id = current_setting('test.favorites_fixture_product')::integer;
  if v_count <> 1 then
    raise exception 'Owner could not read their own favorite';
  end if;

  insert into public.favorites (user_id, product_id)
  values (
    current_setting('test.favorites_user_a')::uuid,
    current_setting('test.favorites_mutation_product')::integer
  );

  select count(*) into v_count
  from public.favorites
  where user_id = current_setting('test.favorites_user_a')::uuid
    and product_id = current_setting('test.favorites_mutation_product')::integer;
  if v_count <> 1 then
    raise exception 'Owner could not add a favorite';
  end if;

  delete from public.favorites
  where user_id = current_setting('test.favorites_user_a')::uuid
    and product_id = current_setting('test.favorites_mutation_product')::integer;

  select count(*) into v_count
  from public.favorites
  where user_id = current_setting('test.favorites_user_a')::uuid
    and product_id = current_setting('test.favorites_mutation_product')::integer;
  if v_count <> 0 then
    raise exception 'Owner could not remove their favorite';
  end if;
end;
$owner_access$;

select set_config('request.jwt.claim.sub', current_setting('test.favorites_user_b'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('test.favorites_user_b'),
    'role', 'authenticated'
  )::text,
  true
);

do $other_account$
declare
  v_count integer;
  v_deleted integer;
  v_updated integer;
begin
  select count(*) into v_count
  from public.favorites
  where user_id = current_setting('test.favorites_user_a')::uuid
    and product_id = current_setting('test.favorites_fixture_product')::integer;
  if v_count <> 0 then
    raise exception 'Second account cannot see the first account''s row';
  end if;

  delete from public.favorites
  where user_id = current_setting('test.favorites_user_a')::uuid
    and product_id = current_setting('test.favorites_fixture_product')::integer;
  get diagnostics v_deleted = row_count;
  if v_deleted <> 0 then
    raise exception 'Second account deleted the first account''s row';
  end if;

  begin
    update public.favorites
       set created_at = now()
     where user_id = current_setting('test.favorites_user_a')::uuid
       and product_id = current_setting('test.favorites_fixture_product')::integer;
    get diagnostics v_updated = row_count;
    if v_updated <> 0 then
      raise exception 'Second account updated the first account''s row';
    end if;
  exception
    when insufficient_privilege then
      null;
  end;

  begin
    insert into public.favorites (user_id, product_id)
    values (
      current_setting('test.favorites_user_a')::uuid,
      current_setting('test.favorites_mutation_product')::integer
    );
    raise exception 'TEST_ASSERTION: forged user_id insert was accepted';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$other_account$;

set local role anon;
do $anonymous_access$
begin
  begin
    perform 1 from public.favorites limit 1;
    raise exception 'TEST_ASSERTION: anon read was allowed';
  exception
    when insufficient_privilege then
      null;
  end;

  begin
    insert into public.favorites (user_id, product_id)
    values (
      current_setting('test.favorites_user_a')::uuid,
      current_setting('test.favorites_mutation_product')::integer
    );
    raise exception 'TEST_ASSERTION: anon write was allowed';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$anonymous_access$;

rollback;
