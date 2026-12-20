-- Restaurant panel, orders and guest API. One function per client method, each with a single `p jsonb` argument.
-- Nothing in `p` about identity, role, price or total is trusted.

create function private.patch_text(p jsonb, k text, cur text) returns text language sql immutable set search_path = '' as $$
  select case when p ? k then coalesce(btrim(p ->> k), '') else cur end
$$;
create function private.lim(p jsonb, dflt int default 10) returns int language sql immutable set search_path = '' as $$
  select least(greatest(coalesce((p ->> 'pageSize')::int, dflt), 1), 100)
$$;
create function private.off(p jsonb, dflt int default 10) returns int language sql immutable set search_path = '' as $$
  select (greatest(coalesce((p ->> 'page')::int, 1), 1) - 1) * private.lim(p, dflt)
$$;
create function private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Tashkent')::date $$;
create function private.local_day(t timestamptz) returns date language sql stable set search_path = '' as $$ select (t at time zone 'Asia/Tashkent')::date $$;
create function private.rest_json(r public.restaurants) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(r) - 'next_order_number'
$$;

-- Profile and branding --------------------------------------------------------------------------------------------------------
create function public.rest_get(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select private.rest_json(private.require_rest(private.to_uuid(p ->> 'restaurantId')))
$$;

create function public.rest_update(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  patch jsonb := p -> 'patch'; keys text[]; r public.restaurants;
  brand constant text[] := '{logo_url,cover_image_url,primary_color,secondary_color}';
  general constant text[] := '{name,slug,description,address,phone,email,social_links,opening_hours,delivery,notifications}';
begin
  if jsonb_typeof(patch) is distinct from 'object' then perform private.fail('rule:invalid_input'); end if;
  select array_agg(k) into keys from jsonb_object_keys(patch) k;
  if keys is null or not keys <@ (brand || general) then perform private.fail('rule:invalid_input'); end if;
  r := private.require_rest(private.to_uuid(p ->> 'restaurantId'));
  if keys && general then perform private.require_rest(r.id, '{settings.manage}'); end if;
  if keys && brand then perform private.require_rest(r.id, '{branding.manage}'); end if;
  if patch ? 'phone' and coalesce(btrim(patch ->> 'phone'), '') = '' then perform private.fail('rule:invalid_input'); end if;
  update public.restaurants x set
    name = private.patch_text(patch, 'name', x.name), slug = private.patch_text(patch, 'slug', x.slug),
    description = private.patch_text(patch, 'description', x.description), address = private.patch_text(patch, 'address', x.address),
    phone = private.patch_text(patch, 'phone', x.phone), email = private.patch_text(patch, 'email', x.email),
    social_links = coalesce(patch -> 'social_links', x.social_links), opening_hours = coalesce(patch -> 'opening_hours', x.opening_hours),
    delivery = coalesce(patch -> 'delivery', x.delivery), notifications = coalesce(patch -> 'notifications', x.notifications),
    primary_color = private.patch_text(patch, 'primary_color', x.primary_color), secondary_color = private.patch_text(patch, 'secondary_color', x.secondary_color),
    logo_url = case when patch ? 'logo_url' then patch ->> 'logo_url' else x.logo_url end,
    cover_image_url = case when patch ? 'cover_image_url' then patch ->> 'cover_image_url' else x.cover_image_url end,
    updated_at = now()
  where x.id = r.id returning * into r;
  perform private.log(case when keys && general then 'restaurant.updated' else 'restaurant.branding_updated' end, 'restaurant', r.id::text, r.id,
    jsonb_build_object('name', r.name, 'fields', keys));
  return private.rest_json(r);
end $$;

-- Called after the file itself was removed from storage: clears every reference to it.
create function public.rest_image_deleted(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare rid uuid := private.to_uuid(p ->> 'restaurantId'); path text := p ->> 'path';
begin
  perform private.require_rest(rid);
  if split_part(coalesce(path, ''), '/', 2) is distinct from rid::text or not private.can_write_path(path) then perform private.fail('forbidden:storage_path'); end if;
  update public.restaurants set logo_url = case when split_part(logo_url, '?', 1) = path then null else logo_url end,
    cover_image_url = case when split_part(cover_image_url, '?', 1) = path then null else cover_image_url end where id = rid;
  update public.products set image_url = null where restaurant_id = rid and split_part(image_url, '?', 1) = path;
  perform private.log('restaurant.image_deleted', 'image', path, rid, jsonb_build_object('path', path));
end $$;

-- Menu ------------------------------------------------------------------------------------------------------------------------
create function public.rest_categories(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'));
begin
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.sort_order, c.name), '[]') from public.categories c where c.restaurant_id = r.id);
end $$;

create function public.rest_category_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{categories.manage}'); c public.categories; i jsonb := p -> 'input';
begin
  if p ? 'id' then
    update public.categories x set name = private.patch_text(i, 'name', x.name), is_active = coalesce((i ->> 'is_active')::boolean, x.is_active)
      where x.id = private.to_uuid(p ->> 'id') and x.restaurant_id = r.id returning * into c;
    if not found then perform private.fail('rule:not_found'); end if;
  else
    insert into public.categories (restaurant_id, name, is_active, sort_order)
      values (r.id, btrim(i ->> 'name'), coalesce((i ->> 'is_active')::boolean, true),
        (select coalesce(max(sort_order), -1) + 1 from public.categories where restaurant_id = r.id)) returning * into c;
  end if;
  perform private.log(case when p ? 'id' then 'category.updated' else 'category.created' end, 'category', c.id::text, r.id, jsonb_build_object('name', c.name));
  return to_jsonb(c);
end $$;

create function public.rest_category_delete(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{categories.manage}'); c public.categories; dest uuid := private.to_uuid(p ->> 'moveProductsTo');
begin
  select * into c from public.categories where id = private.to_uuid(p ->> 'id') and restaurant_id = r.id for update;
  if not found then perform private.fail('rule:not_found'); end if;
  if exists (select 1 from public.products where restaurant_id = r.id and category_id = c.id) then
    if coalesce(p ->> 'moveProductsTo', '') = '' then perform private.fail('rule:category_has_products'); end if;
    if dest is null or dest = c.id or not exists (select 1 from public.categories where id = dest and restaurant_id = r.id) then perform private.fail('rule:not_found'); end if;
    update public.products set category_id = dest, updated_at = now() where restaurant_id = r.id and category_id = c.id;
  end if;
  delete from public.categories where id = c.id;
  perform private.log('category.deleted', 'category', c.id::text, r.id, jsonb_build_object('name', c.name, 'movedTo', dest));
end $$;

create function public.rest_category_move(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{categories.manage}'); ids uuid[]; i int; j int; cid uuid := private.to_uuid(p ->> 'id'); other uuid;
begin
  perform 1 from public.restaurants where id = r.id for update; -- serialises concurrent reorders
  select array_agg(id order by sort_order, name) into ids from public.categories where restaurant_id = r.id;
  i := array_position(ids, cid);
  if i is null then perform private.fail('rule:not_found'); end if;
  j := case when p ->> 'direction' = 'up' then i - 1 else i + 1 end;
  if j < 1 or j > cardinality(ids) then return; end if;
  other := ids[j]; ids[j] := cid; ids[i] := other;
  update public.categories c set sort_order = array_position(ids, c.id) - 1 where c.restaurant_id = r.id;
  perform private.log('category.reordered', 'category', cid::text, r.id, jsonb_build_object('direction', p ->> 'direction'));
end $$;

create function public.rest_products(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'));
begin
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.name), '[]') from public.products x where x.restaurant_id = r.id);
end $$;

create function public.rest_product_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{menu.manage}'); x public.products; i jsonb := p -> 'input'; cap int;
begin
  if (i ? 'price' and not private.int_between(i -> 'price', 1, 100000000))
    or (i ? 'category_id' and not exists (select 1 from public.categories where id = private.to_uuid(i ->> 'category_id') and restaurant_id = r.id))
  then perform private.fail('rule:invalid_input'); end if;
  if p ? 'id' then
    update public.products y set category_id = coalesce(private.to_uuid(i ->> 'category_id'), y.category_id), name = private.patch_text(i, 'name', y.name),
      description = private.patch_text(i, 'description', y.description), price = coalesce((i ->> 'price')::bigint, y.price),
      image_url = case when i ? 'image_url' then i ->> 'image_url' else y.image_url end,
      is_available = coalesce((i ->> 'is_available')::boolean, y.is_available), is_popular = coalesce((i ->> 'is_popular')::boolean, y.is_popular), updated_at = now()
    where y.id = private.to_uuid(p ->> 'id') and y.restaurant_id = r.id returning * into x;
    if not found then perform private.fail('rule:not_found'); end if;
  else
    perform 1 from public.restaurants where id = r.id for update;
    select max_products into cap from public.subscription_plans where id = r.plan_id;
    if cap is not null and (select count(*) from public.products where restaurant_id = r.id) >= cap then perform private.fail('rule:plan_limit'); end if;
    insert into public.products (restaurant_id, category_id, name, description, price, image_url, is_available, is_popular)
      values (r.id, private.to_uuid(i ->> 'category_id'), btrim(i ->> 'name'), coalesce(btrim(i ->> 'description'), ''), (i ->> 'price')::bigint, i ->> 'image_url',
        coalesce((i ->> 'is_available')::boolean, true), coalesce((i ->> 'is_popular')::boolean, false)) returning * into x;
  end if;
  perform private.log(case when p ? 'id' then 'product.updated' else 'product.created' end, 'product', x.id::text, r.id, jsonb_build_object('name', x.name));
  return to_jsonb(x);
end $$;

create function public.rest_product_delete(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{menu.manage}'); x public.products;
begin
  delete from public.products where id = private.to_uuid(p ->> 'id') and restaurant_id = r.id returning * into x;
  if not found then perform private.fail('rule:not_found'); end if;
  perform private.log('product.deleted', 'product', x.id::text, r.id, jsonb_build_object('name', x.name));
  return to_jsonb(split_part(x.image_url, '?', 1)); -- path, so the client can remove the file
end $$;

-- Promotions ------------------------------------------------------------------------------------------------------------------
create function private.running(x public.promotions) returns boolean language sql stable set search_path = '' as $$
  select x.is_active and x.starts_at <= now() and (x.ends_at is null or x.ends_at > now())
$$;
create function public.rest_promotions(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{promotions.manage}');
begin
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') from public.promotions x where x.restaurant_id = r.id);
end $$;
create function public.rest_promotion_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{promotions.manage}'); x public.promotions; i jsonb := p -> 'input';
begin
  if (i ? 'discount_percent' and not private.int_between(i -> 'discount_percent', 1, 90)) or (i ? 'min_order' and not private.int_between(i -> 'min_order', 0, 10000000))
  then perform private.fail('rule:invalid_input'); end if;
  if p ? 'id' then
    update public.promotions y set title = private.patch_text(i, 'title', y.title), description = private.patch_text(i, 'description', y.description),
      discount_percent = coalesce((i ->> 'discount_percent')::int, y.discount_percent), min_order = coalesce((i ->> 'min_order')::bigint, y.min_order),
      order_type = coalesce(i ->> 'order_type', y.order_type), starts_at = coalesce((i ->> 'starts_at')::timestamptz, y.starts_at),
      ends_at = case when i ? 'ends_at' then (i ->> 'ends_at')::timestamptz else y.ends_at end, is_active = coalesce((i ->> 'is_active')::boolean, y.is_active), updated_at = now()
    where y.id = private.to_uuid(p ->> 'id') and y.restaurant_id = r.id returning * into x;
    if not found then perform private.fail('rule:not_found'); end if;
  else
    insert into public.promotions (restaurant_id, title, description, discount_percent, min_order, order_type, starts_at, ends_at, is_active)
      values (r.id, btrim(i ->> 'title'), coalesce(btrim(i ->> 'description'), ''), (i ->> 'discount_percent')::int, coalesce((i ->> 'min_order')::bigint, 0),
        coalesce(i ->> 'order_type', 'all'), coalesce((i ->> 'starts_at')::timestamptz, now()), (i ->> 'ends_at')::timestamptz, coalesce((i ->> 'is_active')::boolean, true)) returning * into x;
  end if;
  perform private.log(case when p ? 'id' then 'promotion.updated' else 'promotion.created' end, 'promotion', x.id::text, r.id, jsonb_build_object('name', x.title, 'percent', x.discount_percent));
  return to_jsonb(x);
end $$;
create function public.rest_promotion_delete(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{promotions.manage}'); x public.promotions;
begin
  delete from public.promotions where id = private.to_uuid(p ->> 'id') and restaurant_id = r.id returning * into x;
  if not found then perform private.fail('rule:not_found'); end if;
  perform private.log('promotion.deleted', 'promotion', x.id::text, r.id, jsonb_build_object('name', x.title));
end $$;

-- Orders ----------------------------------------------------------------------------------------------------------------------
create function private.order_json(o public.orders, with_items boolean default false) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(o) - 'tracking_hash' || jsonb_build_object(
      'status_history', (select coalesce(jsonb_agg(jsonb_build_object('status', h.status, 'at', h.at, 'by', h.by) order by h.id), '[]')
        from public.order_status_history h where h.restaurant_id = o.restaurant_id and h.order_id = o.id),
      'table_name', (select t.name from public.tables t where t.id = o.table_id))
    || case when with_items then jsonb_build_object('items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.name_snapshot), '[]')
        from public.order_items i where i.restaurant_id = o.restaurant_id and i.order_id = o.id)) else '{}'::jsonb end
$$;

-- The only place orders are created (staff and guests). Prices, discount, fee and totals come from the database, in one transaction.
create function private.place_order(r public.restaurants, i jsonb, staff uuid, hash text) returns public.orders language plpgsql security definer set search_path = '' as $$
declare
  kind text := i ->> 'type'; lines jsonb := i -> 'items'; line jsonb; pr public.products; tid uuid; o public.orders; best public.promotions;
  nm text := left(btrim(coalesce(i ->> 'name', '')), 60); ph text := left(btrim(coalesce(i ->> 'phone', '')), 20); addr text := left(btrim(coalesce(i ->> 'address', '')), 200);
  sub bigint := 0; disc bigint := 0; fee bigint := 0; num int; oid uuid := gen_random_uuid(); rows jsonb := '[]';
begin
  if kind is null or kind not in ('dine_in', 'delivery') then perform private.fail('rule:invalid_input'); end if;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) = 0 then perform private.fail('rule:items_required'); end if;
  if jsonb_array_length(lines) > 30 then perform private.fail('rule:too_many_lines'); end if;
  if kind = 'dine_in' then
    select id into tid from public.tables where id = private.to_uuid(i ->> 'tableId') and restaurant_id = r.id and is_active for update;
    if tid is null then perform private.fail('rule:table_invalid'); end if;
    if ph <> '' and ph !~ '^\+998\d{9}$' then perform private.fail('rule:delivery_fields'); end if;
  else
    if not (r.delivery ->> 'enabled')::boolean then perform private.fail('rule:delivery_disabled'); end if;
    if length(nm) < 2 or ph !~ '^\+998\d{9}$' or length(addr) < 5 then perform private.fail('rule:delivery_fields'); end if;
    fee := (r.delivery ->> 'fee')::bigint;
  end if;
  for line in select * from jsonb_array_elements(lines) loop
    if not private.int_between(line -> 'quantity', 1, 50) then perform private.fail('rule:invalid_quantity'); end if;
    select * into pr from public.products where id = private.to_uuid(line ->> 'productId') and restaurant_id = r.id;
    if not found then perform private.fail('rule:product_invalid'); end if;
    if not pr.is_available then perform private.fail('rule:product_unavailable'); end if;
    sub := sub + pr.price * (line ->> 'quantity')::int;
    rows := rows || jsonb_build_object('product_id', pr.id, 'name_snapshot', pr.name, 'unit_price', pr.price, 'quantity', (line ->> 'quantity')::int,
      'notes', nullif(left(btrim(coalesce(line ->> 'notes', '')), 120), ''));
  end loop;
  if kind = 'delivery' and sub < (r.delivery ->> 'min_order')::bigint then perform private.fail('rule:below_min_order'); end if;
  select * into best from public.promotions x where x.restaurant_id = r.id and private.running(x) and x.order_type in ('all', kind) and sub >= x.min_order
    order by x.discount_percent desc, x.created_at limit 1;
  if found then disc := sub * best.discount_percent / 100; end if;
  update public.restaurants set next_order_number = next_order_number + 1 where id = r.id returning next_order_number - 1 into num;
  insert into public.orders (id, number, restaurant_id, type, table_id, customer_name, customer_phone, delivery_address, delivery_instructions, notes,
      subtotal, discount, promotion_id, delivery_fee, total, created_by, tracking_hash)
    values (oid, num, r.id, kind, tid, coalesce(nullif(nm, ''), 'Mehmon'), nullif(ph, ''), case when kind = 'delivery' then addr end,
      case when kind = 'delivery' then nullif(left(btrim(coalesce(i ->> 'instructions', '')), 200), '') end, nullif(left(btrim(coalesce(i ->> 'notes', '')), 300), ''),
      sub, disc, case when disc > 0 then best.id end, fee, sub - disc + fee, staff, hash) returning * into o;
  insert into public.order_items (order_id, restaurant_id, product_id, name_snapshot, unit_price, quantity, notes)
    select oid, r.id, x.product_id, x.name_snapshot, x.unit_price, x.quantity, x.notes
    from jsonb_to_recordset(rows) x (product_id uuid, name_snapshot text, unit_price bigint, quantity int, notes text);
  insert into public.order_status_history (order_id, restaurant_id, status, by) values (oid, r.id, 'new', staff);
  insert into public.payments (restaurant_id, order_id, amount) values (r.id, oid, o.total);
  if tid is not null then update public.tables set status = 'occupied' where id = tid; end if;
  perform private.log('order.created', 'order', oid::text, r.id, jsonb_build_object('number', num, 'type', kind, 'total', o.total) || case when staff is null then '{"channel":"public"}'::jsonb else '{}'::jsonb end);
  return o;
end $$;

create function public.orders_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{orders.view}');
  st text := coalesce(p ->> 'status', 'all'); ty text := coalesce(p ->> 'type', 'all'); s text := regexp_replace(lower(btrim(coalesce(p ->> 'search', ''))), '^#', '');
  d text := coalesce(p ->> 'date', 'all'); res jsonb;
begin
  with f as (
    select o.id, o.created_at from public.orders o where o.restaurant_id = r.id
      and (st = 'all' or o.status = st or (st = 'active' and o.status not in ('completed', 'cancelled'))) and (ty = 'all' or o.type = ty)
      and (s = '' or o.number::text = s or strpos(lower(o.customer_name), s) > 0 or strpos(coalesce(o.customer_phone, ''), s) > 0)
      and case d when 'today' then private.local_day(o.created_at) = private.today() when 'yesterday' then private.local_day(o.created_at) = private.today() - 1
        when '7d' then o.created_at >= now() - interval '7 days' when '30d' then o.created_at >= now() - interval '30 days' else true end
  ), pg as (select id, created_at from f order by created_at desc, id limit private.lim(p, 15) offset private.off(p, 15))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(private.order_json(o) || jsonb_build_object('items_count',
      (select count(*) from public.order_items i where i.restaurant_id = o.restaurant_id and i.order_id = o.id)) order by o.created_at desc, o.id)
    from pg join public.orders o on o.id = pg.id), '[]')) into res;
  return res;
end $$;

create function public.orders_counts(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{orders.view,kitchen.view}');
begin
  return (select jsonb_build_object('all', count(*), 'active', count(*) filter (where status not in ('completed', 'cancelled')), 'new', count(*) filter (where status = 'new'),
    'accepted', count(*) filter (where status = 'accepted'), 'preparing', count(*) filter (where status = 'preparing'), 'ready', count(*) filter (where status = 'ready'),
    'served', count(*) filter (where status = 'served'), 'completed', count(*) filter (where status = 'completed'), 'cancelled', count(*) filter (where status = 'cancelled'))
    from public.orders where restaurant_id = r.id);
end $$;

create function public.orders_get(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{orders.view,kitchen.view}'); o public.orders;
begin
  select * into o from public.orders where id = private.to_uuid(p ->> 'orderId') and restaurant_id = r.id;
  if not found then perform private.fail('rule:not_found'); end if;
  return private.order_json(o, true);
end $$;

create function public.orders_kitchen(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{kitchen.view}');
begin
  return (select coalesce(jsonb_agg(private.order_json(o, true) order by o.created_at), '[]') from public.orders o
    where o.restaurant_id = r.id and o.status in ('new', 'accepted', 'preparing', 'ready'));
end $$;

create function public.orders_set_status(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants; o public.orders; prev text; nxt text := p ->> 'next'; why text := left(btrim(coalesce(p ->> 'reason', '')), 300); cid uuid;
begin
  if nxt is null or nxt not in ('accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled') then perform private.fail('rule:invalid_transition'); end if;
  r := private.require_rest(private.to_uuid(p ->> 'restaurantId'), case when nxt in ('preparing', 'ready') then '{kitchen.update}'::text[] else '{orders.manage}'::text[] end);
  select * into o from public.orders where id = private.to_uuid(p ->> 'orderId') and restaurant_id = r.id for update;
  if not found then perform private.fail('rule:not_found'); end if;
  prev := o.status;
  if not ((prev = 'new' and nxt in ('accepted', 'cancelled')) or (prev = 'accepted' and nxt in ('preparing', 'cancelled')) or (prev = 'preparing' and nxt in ('ready', 'cancelled'))
    or (prev = 'ready' and nxt = case o.type when 'dine_in' then 'served' else 'completed' end) or (prev = 'served' and nxt = 'completed'))
  then perform private.fail('rule:invalid_transition'); end if;
  if nxt = 'cancelled' and length(why) < 5 then perform private.fail('rule:reason_required'); end if;
  insert into public.order_status_history (order_id, restaurant_id, status, by) values (o.id, r.id, nxt, auth.uid());
  update public.orders set status = nxt, updated_at = now(), cancel_reason = case when nxt = 'cancelled' then why end where id = o.id returning * into o;
  if nxt in ('completed', 'cancelled') then
    update public.payments set status = case nxt when 'completed' then 'paid' else 'cancelled' end, paid_at = case nxt when 'completed' then now() end where order_id = o.id;
    if o.table_id is not null then
      perform 1 from public.tables where id = o.table_id for update;
      if not exists (select 1 from public.orders x where x.table_id = o.table_id and x.status not in ('completed', 'cancelled')) then
        update public.tables set status = 'cleaning' where id = o.table_id;
      end if;
    end if;
  end if;
  if nxt = 'completed' and o.customer_phone is not null then
    insert into public.customers as c (restaurant_id, name, phone, orders_count, total_spent, last_order_at) values (r.id, o.customer_name, o.customer_phone, 1, o.total, now())
      on conflict (restaurant_id, phone) do update set orders_count = c.orders_count + 1, total_spent = c.total_spent + excluded.total_spent, last_order_at = now() returning id into cid;
    if o.delivery_address is not null then
      insert into public.delivery_addresses (restaurant_id, customer_id, address) values (r.id, cid, o.delivery_address)
        on conflict (customer_id, address) do update set last_used_at = now();
    end if;
  end if;
  perform private.log('order.status_changed', 'order', o.id::text, r.id, jsonb_build_object('number', o.number, 'from', prev, 'to', nxt));
  return private.order_json(o);
end $$;

create function public.orders_create(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{orders.manage}'); i jsonb := p -> 'input';
begin
  return private.order_json(private.place_order(r, jsonb_build_object('type', i -> 'type', 'tableId', i -> 'tableId', 'items', i -> 'items', 'name', i -> 'customerName',
    'phone', i -> 'customerPhone', 'address', i -> 'deliveryAddress', 'instructions', i -> 'deliveryInstructions', 'notes', i -> 'notes'), auth.uid(), null));
end $$;

-- Tables ----------------------------------------------------------------------------------------------------------------------
create function public.tables_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{tables.view,tables.manage,orders.manage}'); see boolean := 'orders.view' = any (private.my_rest(r.id));
begin
  return (select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('active_order', case when see then
      (select jsonb_build_object('id', o.id, 'number', o.number, 'total', o.total, 'status', o.status, 'created_at', o.created_at) from public.orders o
        where o.table_id = t.id and o.status not in ('completed', 'cancelled') order by o.created_at desc limit 1) end)
    order by coalesce(substring(t.name from '\d+')::numeric, 0), t.name), '[]') from public.tables t where t.restaurant_id = r.id);
end $$;
create function public.tables_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{tables.manage}'); t public.tables; i jsonb := p -> 'input';
begin
  if i ? 'capacity' and not private.int_between(i -> 'capacity', 1, 30) then perform private.fail('rule:invalid_input'); end if;
  if p ? 'id' then
    select * into t from public.tables where id = private.to_uuid(p ->> 'id') and restaurant_id = r.id for update;
    if not found then perform private.fail('rule:not_found'); end if;
    if i ->> 'is_active' = 'false' and exists (select 1 from public.orders o where o.table_id = t.id and o.status not in ('completed', 'cancelled')) then perform private.fail('rule:table_has_orders'); end if;
    update public.tables x set name = private.patch_text(i, 'name', x.name), capacity = coalesce((i ->> 'capacity')::int, x.capacity), is_active = coalesce((i ->> 'is_active')::boolean, x.is_active)
      where x.id = t.id returning * into t;
  else
    insert into public.tables (restaurant_id, name, capacity) values (r.id, btrim(i ->> 'name'), (i ->> 'capacity')::int) returning * into t;
  end if;
  perform private.log(case when p ? 'id' then 'table.updated' else 'table.created' end, 'table', t.id::text, r.id, jsonb_build_object('name', t.name));
  return to_jsonb(t);
end $$;
create function public.tables_delete(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{tables.manage}'); t public.tables;
begin
  select * into t from public.tables where id = private.to_uuid(p ->> 'id') and restaurant_id = r.id for update;
  if not found then perform private.fail('rule:not_found'); end if;
  if exists (select 1 from public.orders o where o.table_id = t.id and o.status not in ('completed', 'cancelled')) then perform private.fail('rule:table_has_orders'); end if;
  delete from public.tables where id = t.id;
  perform private.log('table.deleted', 'table', t.id::text, r.id, jsonb_build_object('name', t.name));
end $$;
create function public.tables_set_status(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{tables.manage}'); t public.tables;
begin
  update public.tables set status = p ->> 'status' where id = private.to_uuid(p ->> 'id') and restaurant_id = r.id returning * into t;
  if not found then perform private.fail('rule:not_found'); end if;
  perform private.log('table.status_changed', 'table', t.id::text, r.id, jsonb_build_object('name', t.name, 'status', t.status));
  return to_jsonb(t);
end $$;

-- Reports ---------------------------------------------------------------------------------------------------------------------
create view private.order_days as
  select restaurant_id, (created_at at time zone 'Asia/Tashkent')::date as day, type, count(*) filter (where status <> 'cancelled') as n,
    count(*) filter (where status = 'completed') as done, coalesce(sum(total) filter (where status = 'completed'), 0)::bigint as rev
  from public.orders group by 1, 2, 3;
-- kind: n | done | rev. rid null = whole platform. monthly buckets use YYYY-MM keys.
create function private.order_series(first_day date, monthly boolean, kind text, rid uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', b.k, 'value', b.v) order by b.k), '[]') from (
    select to_char(g, case when monthly then 'YYYY-MM' else 'YYYY-MM-DD' end) k,
      coalesce((select sum(case kind when 'n' then d.n when 'done' then d.done else d.rev end) from private.order_days d
        where (rid is null or d.restaurant_id = rid) and d.day >= g::date and d.day < (g + case when monthly then interval '1 month' else interval '1 day' end)::date), 0)::bigint v
    from generate_series(first_day::timestamp, private.today()::timestamp, case when monthly then interval '1 month' else interval '1 day' end) g) b
$$;

create function public.rest_dashboard(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{orders.view,analytics.view}'); money boolean := 'analytics.view' = any (private.my_rest(r.id));
begin
  return jsonb_build_object(
    'today', (select jsonb_build_object('orders', count(*), 'pending', count(*) filter (where status = 'new'), 'preparing', count(*) filter (where status = 'preparing'),
        'completed', count(*) filter (where status = 'completed'), 'revenue', case when money then coalesce(sum(total) filter (where status = 'completed'), 0) end)
      from public.orders where restaurant_id = r.id and status <> 'cancelled' and created_at >= private.today()::timestamp at time zone 'Asia/Tashkent'),
    'revenueSeries', case when money then private.order_series(private.today() - 13, false, 'rev', r.id) end,
    'popular', (select coalesce(jsonb_agg(x.j order by x.u desc, x.pop desc), '[]') from (
      select to_jsonb(pr) || jsonb_build_object('category_name', c.name) j, pr.is_popular pop, coalesce((select sum(i.quantity) from public.order_items i join public.orders o on o.id = i.order_id
          where i.product_id = pr.id and o.status = 'completed' and o.created_at > now() - interval '30 days'), 0) u
      from public.products pr join public.categories c on c.id = pr.category_id where pr.restaurant_id = r.id and pr.is_available order by u desc, pop desc limit 5) x),
    'recent', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at desc), '[]') from (select * from public.orders where restaurant_id = r.id order by created_at desc limit 8) o),
    'tables', (select jsonb_build_object('occupied', count(*) filter (where status = 'occupied'), 'total', count(*)) from public.tables where restaurant_id = r.id and is_active));
end $$;

create function public.rest_report(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{analytics.view}');
  first_day date := private.today() - (case p ->> 'range' when '7d' then 6 when '30d' then 29 else 89 end);
begin
  return (select jsonb_build_object(
      'revenueSeries', private.order_series(first_day, false, 'rev', r.id), 'ordersSeries', private.order_series(first_day, false, 'n', r.id),
      'orders', coalesce(sum(n), 0), 'revenue', coalesce(sum(rev), 0), 'averageOrder', coalesce(round(sum(rev) / nullif(sum(done), 0)), 0),
      'typeSplit', jsonb_build_object(
        'dine_in', jsonb_build_object('orders', coalesce(sum(done) filter (where type = 'dine_in'), 0), 'revenue', coalesce(sum(rev) filter (where type = 'dine_in'), 0)),
        'delivery', jsonb_build_object('orders', coalesce(sum(done) filter (where type = 'delivery'), 0), 'revenue', coalesce(sum(rev) filter (where type = 'delivery'), 0))),
      'topDishes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.units desc), '[]') from (
        select pr.id, pr.name, sum(i.quantity)::bigint units, sum(i.quantity * i.unit_price)::bigint revenue from public.order_items i
          join public.orders o on o.id = i.order_id and o.status = 'completed' and private.local_day(o.created_at) >= first_day join public.products pr on pr.id = i.product_id
          where i.restaurant_id = r.id group by pr.id, pr.name order by units desc limit 8) t))
    from private.order_days where restaurant_id = r.id and day >= first_day);
end $$;

create function public.rest_customers(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{customers.view}');
begin
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.last_order_at desc nulls last), '[]') from public.customers c where c.restaurant_id = r.id);
end $$;
create function public.rest_customer(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{customers.view}'); c public.customers;
begin
  select * into c from public.customers where id = private.to_uuid(p ->> 'customerId') and restaurant_id = r.id;
  if not found then perform private.fail('rule:not_found'); end if;
  return jsonb_build_object('customer', to_jsonb(c), 'orders', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at desc), '[]')
    from (select * from public.orders where restaurant_id = r.id and customer_phone = c.phone and status <> 'cancelled' order by created_at desc limit 30) o));
end $$;
create function public.rest_staff(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.require_rest(private.to_uuid(p ->> 'restaurantId'), '{staff.manage}');
begin
  return (select coalesce(jsonb_agg(to_jsonb(u) || jsonb_build_object('role', m.role, 'restaurant_name', r.name, 'restaurant_id', r.id, 'member_id', m.id,
      'permissions', private.effective(m.role, u.id, r.id)) order by u.full_name), '[]')
    from public.restaurant_members m join public.profiles u on u.id = m.user_id where m.restaurant_id = r.id);
end $$;

-- Guests (anon) ---------------------------------------------------------------------------------------------------------------
create function private.day_hours(h jsonb) returns jsonb language sql stable set search_path = '' as $$
  select h -> (array['mon','tue','wed','thu','fri','sat','sun'])[extract(isodow from now() at time zone 'Asia/Tashkent')::int]
$$;
create function private.is_open(h jsonb) returns boolean language sql stable set search_path = '' as $$
  select coalesce(not (d ->> 'closed')::boolean and (now() at time zone 'Asia/Tashkent')::time >= (d ->> 'open')::time and (now() at time zone 'Asia/Tashkent')::time < (d ->> 'close')::time, false)
  from (select private.day_hours(h) d) x
$$;
create function private.card(r public.restaurants) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('slug', r.slug, 'name', r.name, 'category', r.category, 'description', r.description, 'address', r.address, 'logo_url', r.logo_url,
    'cover_image_url', r.cover_image_url, 'primary_color', r.primary_color, 'secondary_color', r.secondary_color, 'is_open', private.is_open(r.opening_hours),
    'today_hours', private.day_hours(r.opening_hours), 'delivery', jsonb_build_object('enabled', r.delivery -> 'enabled', 'fee', r.delivery -> 'fee', 'min_order', r.delivery -> 'min_order'))
$$;
create function private.by_slug(s text) returns public.restaurants language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants;
begin
  select * into r from public.restaurants where slug = s and status = 'active';
  if not found then perform private.fail('rule:restaurant_not_found'); end if;
  return r;
end $$;
create function private.popularity(rid uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.orders where restaurant_id = rid and status <> 'cancelled' and created_at > now() - interval '90 days'
$$;

create function public.public_restaurants(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (select lower(btrim(coalesce(p ->> 'search', ''))) s, lower(btrim(coalesce(p ->> 'category', ''))) c)
  select coalesce(jsonb_agg(x.j order by x.pop desc, x.name), '[]') from (
    select private.card(r) j, r.name, case when p ->> 'sort' = 'name' then 0 else private.popularity(r.id) end pop from public.restaurants r, a
    where r.status = 'active' and (a.s = '' or strpos(lower(r.name), a.s) > 0 or strpos(lower(r.category), a.s) > 0) and (a.c = '' or lower(r.category) = a.c)
      and (p ->> 'openNow' is distinct from 'true' or private.is_open(r.opening_hours)) order by pop desc, r.name limit 200) x
$$;
create function public.public_home(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'featured', (select coalesce(jsonb_agg(x.j order by x.pop desc, x.name), '[]') from (
      select private.card(r) j, r.name, private.popularity(r.id) pop from public.restaurants r where r.status = 'active' order by pop desc, r.name limit 6) x),
    'popularDishes', (select coalesce(jsonb_agg(x.j order by x.u desc, x.pop desc, x.name), '[]') from (
      select jsonb_build_object('id', pr.id, 'name', pr.name, 'description', pr.description, 'price', pr.price, 'image_url', pr.image_url, 'restaurant_name', r.name, 'restaurant_slug', r.slug) j,
        pr.name, pr.is_popular pop, coalesce(s.u, 0) u
      from public.products pr join public.restaurants r on r.id = pr.restaurant_id and r.status = 'active' join public.categories c on c.id = pr.category_id and c.is_active
      left join (select i.product_id, sum(i.quantity) u from public.order_items i join public.orders o on o.id = i.order_id and o.status <> 'cancelled' and o.created_at > now() - interval '90 days'
        group by 1) s on s.product_id = pr.id
      where pr.is_available order by u desc, pop desc, pr.name limit 8) x))
$$;
create function public.public_menu(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.by_slug(p ->> 'slug');
begin
  return jsonb_build_object(
    'restaurant', private.card(r) || jsonb_build_object('id', r.id, 'phone', r.phone, 'social_links', r.social_links, 'opening_hours', r.opening_hours, 'delivery', r.delivery),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c) order by c.sort_order, c.name), '[]') from public.categories c where c.restaurant_id = r.id and c.is_active),
    'products', (select coalesce(jsonb_agg(to_jsonb(x) order by x.is_popular desc, x.name), '[]') from public.products x join public.categories c on c.id = x.category_id and c.is_active
      where x.restaurant_id = r.id and x.is_available),
    'promotions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.discount_percent desc), '[]') from public.promotions x where x.restaurant_id = r.id and private.running(x)));
end $$;
create function public.public_table(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants := private.by_slug(p ->> 'slug'); t public.tables;
begin
  select * into t from public.tables where id = private.to_uuid(p ->> 'tableId') and restaurant_id = r.id and is_active;
  if not found then perform private.fail('rule:table_invalid'); end if;
  return jsonb_build_object('id', t.id, 'name', t.name, 'capacity', t.capacity);
end $$;
-- Many guests of one restaurant share its Wi-Fi address, hence the generous per-address limit.
create function public.public_order_create(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.restaurants; o public.orders; token text := private.new_token(); i jsonb := p -> 'input';
begin
  perform private.rate_limit('order', 20, interval '1 minute');
  r := private.by_slug(i ->> 'slug');
  if not private.is_open(r.opening_hours) then perform private.fail('rule:restaurant_closed'); end if;
  o := private.place_order(r, jsonb_build_object('type', i -> 'type', 'tableId', i -> 'tableId', 'items', i -> 'items', 'name', i #> '{customer,name}', 'phone', i #> '{customer,phone}',
    'address', i #> '{customer,address}', 'instructions', i #> '{customer,instructions}', 'notes', i -> 'notes'), null, private.sha(token));
  return jsonb_build_object('orderId', o.id, 'number', o.number, 'trackingToken', token);
end $$;
-- Same error for "no such order" and "wrong token": never reveal which orders exist.
create function public.public_order_track(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = private.to_uuid(p ->> 'orderId') and tracking_hash = private.sha(coalesce(p ->> 'token', ''));
  if not found then perform private.fail('rule:tracking_invalid'); end if;
  return jsonb_build_object('number', o.number, 'status', o.status, 'type', o.type, 'created_at', o.created_at, 'cancel_reason', o.cancel_reason,
    'restaurant_name', (select name from public.restaurants where id = o.restaurant_id), 'subtotal', o.subtotal, 'discount', o.discount, 'delivery_fee', o.delivery_fee, 'total', o.total,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'quantity', i.quantity, 'unit_price', i.unit_price) order by i.name_snapshot), '[]') from public.order_items i where i.order_id = o.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('status', h.status, 'at', h.at) order by h.id), '[]') from public.order_status_history h where h.order_id = o.id));
end $$;
