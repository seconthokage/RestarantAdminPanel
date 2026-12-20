-- Super Admin panel, administrators, invitations and applications. Same conventions as the restaurant API.

create function private.range_start(rng text) returns date language sql stable set search_path = '' as $$
  select case rng when '30d' then private.today() - 29 when '90d' then private.today() - 89 else (date_trunc('month', private.today()::timestamp) - interval '11 months')::date end
$$;
-- Every paying subscription earns price_monthly / 30 for each day since its restaurant was created, under its current plan.
create function private.sub_days(first_day date) returns table (day date, plan_id uuid, amount numeric) language sql stable security definer set search_path = '' as $$
  select g::date, s.plan_id, pl.price_monthly / 30.0 from public.subscriptions s join public.subscription_plans pl on pl.id = s.plan_id and pl.price_monthly > 0
    join public.restaurants r on r.id = s.restaurant_id
    cross join lateral generate_series(greatest(first_day, private.local_day(r.created_at))::timestamp, private.today()::timestamp, interval '1 day') g
  where s.status in ('active', 'past_due')
$$;
create function private.revenue_series(rng text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', b.k, 'value', b.v) order by b.k), '[]') from (
    select to_char(g, case when rng = '12m' then 'YYYY-MM' else 'YYYY-MM-DD' end) k, round(coalesce(sum(d.amount), 0))::bigint v
    from generate_series(private.range_start(rng)::timestamp, private.today()::timestamp, interval '1 day') g left join private.sub_days(private.range_start(rng)) d on d.day = g::date
    group by 1) b
$$;
create function private.mrr() returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(pl.price_monthly), 0)::bigint from public.subscriptions s join public.subscription_plans pl on pl.id = s.plan_id where s.status in ('active', 'past_due')
$$;
create function private.paying() returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.subscriptions s join public.subscription_plans pl on pl.id = s.plan_id where s.status in ('active', 'past_due') and pl.price_monthly > 0
$$;
create function private.list_item(r public.restaurants) returns jsonb language sql stable security definer set search_path = '' as $$
  select private.rest_json(r) || jsonb_build_object('plan_code', (select code from public.subscription_plans where id = r.plan_id), 'plan_name', (select name from public.subscription_plans where id = r.plan_id),
    'owner_name', coalesce((select full_name from public.profiles where id = r.owner_id), ''), 'orders_count', (select count(*) from public.orders o where o.restaurant_id = r.id and o.status = 'completed'))
$$;

create function public.platform_overview(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rev jsonb;
begin
  perform private.require_platform();
  rev := private.revenue_series('12m');
  return jsonb_build_object(
    'restaurants', (select jsonb_build_object('total', count(*), 'active', count(*) filter (where status = 'active'), 'suspended', count(*) filter (where status = 'suspended'),
      'pending', count(*) filter (where status = 'pending')) from public.restaurants),
    'pendingApplications', (select count(*) from public.restaurant_applications where status = 'pending'),
    'users', (select count(*) from public.profiles), 'totalOrders', (select count(*) from public.orders where status <> 'cancelled'),
    'revenueMonth', rev -> -1 -> 'value', 'mrr', private.mrr(),
    'plansBreakdown', (select coalesce(jsonb_agg(jsonb_build_object('code', pl.code, 'name', pl.name, 'count',
      (select count(*) from public.subscriptions s where s.plan_id = pl.id and s.status <> 'cancelled')) order by pl.sort_order), '[]') from public.subscription_plans pl),
    'restaurantGrowth', (select jsonb_agg(jsonb_build_object('date', to_char(g, 'YYYY-MM'), 'value', (select count(*) from public.restaurants r where private.local_day(r.created_at) < (g + interval '1 month')::date)) order by g)
      from generate_series(private.range_start('12m')::timestamp, private.today()::timestamp, interval '1 month') g),
    'ordersMonthly', private.order_series(private.range_start('12m'), true, 'n'),
    'recentActivity', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]') from (select * from public.activity_logs order by created_at desc limit 8) a),
    'recentRestaurants', (select coalesce(jsonb_agg(private.rest_json(r) order by r.created_at desc), '[]') from (select * from public.restaurants order by created_at desc limit 5) r));
end $$;

create function public.platform_restaurants(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); st text := coalesce(p ->> 'status', 'all'); pl text := coalesce(p ->> 'planId', 'all');
  so text := coalesce(p ->> 'sort', 'created_at'); sign int := case when p ->> 'dir' = 'asc' then 1 else -1 end; res jsonb;
begin
  perform private.require_platform('{restaurants.view}');
  with f as (
    select r.id, row_number() over (order by case when so = 'orders' then sign * (select count(*) from public.orders o where o.restaurant_id = r.id and o.status = 'completed') end,
        case when so = 'name' and sign = 1 then lower(r.name) end, case when so = 'name' and sign = -1 then lower(r.name) end desc,
        case when so = 'created_at' then sign * extract(epoch from r.created_at) end, r.id) rn
    from public.restaurants r left join public.profiles u on u.id = r.owner_id
    where (s = '' or strpos(lower(r.name), s) > 0 or strpos(lower(coalesce(u.full_name, '')), s) > 0) and (st = 'all' or r.status = st) and (pl = 'all' or r.plan_id::text = pl)
  ), pg as (select * from f order by rn limit private.lim(p) offset private.off(p))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(private.list_item(r) order by pg.rn) from pg join public.restaurants r on r.id = pg.id), '[]')) into res;
  return res;
end $$;

create function public.platform_restaurant(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.restaurants;
begin
  perform private.require_platform('{restaurants.view}');
  select * into r from public.restaurants where id = private.to_uuid(p ->> 'id');
  if not found then perform private.fail('rule:not_found'); end if;
  return private.list_item(r) || jsonb_build_object(
    'subscription', (select to_jsonb(s) from public.subscriptions s where s.restaurant_id = r.id),
    'orders30d', (select coalesce(sum(done), 0) from private.order_days where restaurant_id = r.id and day > private.today() - 30),
    'revenue30d', (select coalesce(sum(rev), 0) from private.order_days where restaurant_id = r.id and day > private.today() - 30),
    'ordersSeries30d', private.order_series(private.today() - 29, false, 'done', r.id),
    'members', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('full_name', u.full_name, 'email', u.email) order by m.created_at), '[]')
      from public.restaurant_members m join public.profiles u on u.id = m.user_id where m.restaurant_id = r.id));
end $$;

create function public.platform_restaurant_status(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.restaurants; nxt text := p ->> 'status'; why text := btrim(coalesce(p ->> 'reason', ''));
begin
  perform private.require_platform('{restaurants.manage}');
  if nxt is null or nxt not in ('active', 'suspended') then perform private.fail('rule:invalid_input'); end if;
  if nxt = 'suspended' and length(why) < 5 then perform private.fail('rule:reason_required'); end if;
  update public.restaurants set status = nxt, updated_at = now() where id = private.to_uuid(p ->> 'id') and status = case nxt when 'active' then 'suspended' else 'active' end returning * into r;
  if not found then perform private.fail('rule:not_found'); end if;
  perform private.log(case nxt when 'active' then 'restaurant.reactivated' else 'restaurant.suspended' end, 'restaurant', r.id::text, r.id,
    jsonb_build_object('name', r.name) || case when nxt = 'suspended' then jsonb_build_object('reason', left(why, 300)) else '{}'::jsonb end);
end $$;

-- Applications ----------------------------------------------------------------------------------------------------------------
create function public.public_apply(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare i jsonb := p -> 'input'; a public.restaurant_applications; mail text := lower(btrim(coalesce(i ->> 'email', '')));
begin
  perform private.rate_limit('apply', 3, interval '1 hour');
  if exists (select 1 from public.restaurant_applications where email = mail and status = 'pending') then perform private.fail('rule:duplicate_application'); end if;
  insert into public.restaurant_applications (restaurant_name, owner_name, email, phone, city, address, category, message)
    values (btrim(i ->> 'restaurant_name'), btrim(i ->> 'owner_name'), mail, btrim(i ->> 'phone'), btrim(i ->> 'city'), coalesce(btrim(i ->> 'address'), ''), btrim(i ->> 'category'), coalesce(btrim(i ->> 'message'), ''))
    returning * into a;
  insert into public.notifications (title, body, type, link) values ('Yangi ariza', a.restaurant_name || ' (' || a.city || ')', 'info', '/platform/applications');
end $$;
create function public.platform_applications(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); st text := coalesce(p ->> 'status', 'all'); res jsonb;
begin
  perform private.require_platform('{applications.review}');
  with f as (select * from public.restaurant_applications a where (st = 'all' or a.status = st)
    and (s = '' or strpos(lower(a.restaurant_name), s) > 0 or strpos(lower(a.owner_name), s) > 0 or strpos(a.email, s) > 0))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from
    (select * from f order by created_at desc limit private.lim(p) offset private.off(p)) x), '[]')) into res;
  return res;
end $$;
create function public.platform_application_counts(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_platform('{applications.review}');
  return (select jsonb_build_object('pending', count(*) filter (where status = 'pending'), 'approved', count(*) filter (where status = 'approved'), 'rejected', count(*) filter (where status = 'rejected'))
    from public.restaurant_applications);
end $$;
-- Creates the restaurant plus a pending owner invitation. The reviewer gets the link from Administrators > Invitations (resend).
create function public.platform_application_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.require_platform('{applications.review}'); a public.restaurant_applications; r public.restaurants; base text; sl text; n int := 1; free uuid;
begin
  select * into a from public.restaurant_applications where id = private.to_uuid(p ->> 'id') for update;
  if not found then perform private.fail('rule:not_found'); end if;
  if a.status <> 'pending' then perform private.fail('rule:not_pending'); end if;
  perform pg_advisory_xact_lock(hashtext('restaurant_slug'));
  base := left(btrim(regexp_replace(regexp_replace(lower(a.restaurant_name), '[''ʻʼ‘’`]', '', 'g'), '[^a-z0-9]+', '-', 'g'), '-'), 34);
  if length(base) < 3 then base := 'restaurant'; end if;
  sl := base;
  while exists (select 1 from public.restaurants where slug = sl) loop n := n + 1; sl := base || '-' || n; end loop;
  select id into free from public.subscription_plans order by (code = 'free') desc, sort_order limit 1;
  insert into public.restaurants (name, slug, address, phone, email, category, plan_id) values (a.restaurant_name, sl, left(a.city || ', ' || a.address, 200), a.phone, a.email, a.category, free) returning * into r;
  insert into public.subscriptions (restaurant_id, plan_id, current_period_end) values (r.id, free, now() + interval '30 days');
  insert into public.administrator_invitations (email, role, restaurant_id, permissions, token_hash, invited_by, invited_by_name, expires_at)
    values (a.email, 'restaurant_owner', r.id, private.role_defaults('restaurant_owner'), private.sha(private.new_token()), me.id, me.full_name, now() + interval '7 days');
  update public.restaurant_applications set status = 'approved', reviewed_by = me.id, reviewed_at = now() where id = a.id;
  perform private.log('restaurant.approved', 'restaurant', r.id::text, r.id, jsonb_build_object('name', r.name));
  return private.rest_json(r);
end $$;
create function public.platform_application_reject(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.require_platform('{applications.review}'); a public.restaurant_applications; why text := left(btrim(coalesce(p ->> 'reason', '')), 300);
begin
  if length(why) < 5 then perform private.fail('rule:reason_required'); end if;
  update public.restaurant_applications set status = 'rejected', rejection_reason = why, reviewed_by = me.id, reviewed_at = now() where id = private.to_uuid(p ->> 'id') and status = 'pending' returning * into a;
  if not found then perform private.fail('rule:not_pending'); end if;
  perform private.log('application.rejected', 'application', a.id::text, null, jsonb_build_object('name', a.restaurant_name, 'reason', why));
end $$;

-- Plans, subscriptions, analytics ---------------------------------------------------------------------------------------------
create function public.platform_plans(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_platform('{subscriptions.view,restaurants.view}');
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order), '[]') from public.subscription_plans x);
end $$;
create function public.platform_plan_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.subscription_plans := jsonb_populate_record(null::public.subscription_plans, p -> 'plan'); x public.subscription_plans; upd boolean := coalesce(p -> 'plan' ->> 'id', '') <> '';
begin
  perform private.require_platform('{subscriptions.manage}');
  if upd then
    update public.subscription_plans set code = i.code, name = i.name, price_monthly = i.price_monthly, duration_days = i.duration_days, max_restaurants = i.max_restaurants, max_employees = i.max_employees,
      max_products = i.max_products, features = i.features, is_active = i.is_active, sort_order = i.sort_order where id = i.id returning * into x;
    if not found then perform private.fail('rule:not_found'); end if;
  else
    insert into public.subscription_plans (code, name, price_monthly, duration_days, max_restaurants, max_employees, max_products, features, is_active, sort_order)
      values (i.code, i.name, i.price_monthly, i.duration_days, i.max_restaurants, i.max_employees, i.max_products, i.features, i.is_active, i.sort_order) returning * into x;
  end if;
  perform private.log(case when upd then 'plan.updated' else 'plan.created' end, 'plan', x.id::text, null, jsonb_build_object('name', x.name));
  return to_jsonb(x);
end $$;
create function public.platform_subscriptions(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); st text := coalesce(p ->> 'status', 'all'); pl text := coalesce(p ->> 'planId', 'all'); res jsonb;
begin
  perform private.require_platform('{subscriptions.view}');
  with f as (select x.*, r.name restaurant_name, q.name plan_name, q.price_monthly from public.subscriptions x join public.restaurants r on r.id = x.restaurant_id join public.subscription_plans q on q.id = x.plan_id
    where (s = '' or strpos(lower(r.name), s) > 0) and (st = 'all' or x.status = st) and (pl = 'all' or x.plan_id::text = pl))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(to_jsonb(y) order by y.restaurant_name, y.id) from
    (select * from f order by restaurant_name, id limit private.lim(p) offset private.off(p)) y), '[]')) into res;
  return res;
end $$;
create function public.platform_revenue_series(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_platform('{analytics.view}'); return private.revenue_series(p ->> 'range'); end $$;
create function public.platform_revenue_summary(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m bigint := private.mrr(); n bigint := private.paying();
begin
  perform private.require_platform('{analytics.view}');
  return (with d as materialized (select plan_id, sum(amount) v from private.sub_days(private.range_start(p ->> 'range')) group by 1)
    select jsonb_build_object('total', round(coalesce((select sum(v) from d), 0))::bigint, 'mrr', m, 'paying', n, 'arpu', coalesce(round(m::numeric / nullif(n, 0)), 0),
      'byPlan', (select coalesce(jsonb_agg(jsonb_build_object('plan_id', x.id, 'name', x.name, 'value', round(coalesce(d.v, 0))::bigint) order by x.sort_order), '[]')
        from public.subscription_plans x left join d on d.plan_id = x.id)));
end $$;
create function public.platform_gmv_series(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_platform('{analytics.view}'); return private.order_series(private.range_start(p ->> 'range'), p ->> 'range' = '12m', 'rev'); end $$;
create function public.platform_analytics(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare monthly boolean := p ->> 'range' = '12m'; d0 date := private.range_start(p ->> 'range');
begin
  perform private.require_platform('{analytics.view}');
  return jsonb_build_object(
    'ordersSeries', private.order_series(d0, monthly, 'n'),
    'newRestaurantsSeries', (select coalesce(jsonb_agg(jsonb_build_object('date', k, 'value', v) order by k), '[]') from
      (select to_char(private.local_day(created_at), case when monthly then 'YYYY-MM' else 'YYYY-MM-DD' end) k, count(*) v from public.restaurants where private.local_day(created_at) >= d0 group by 1) x),
    'ordersByType', (select jsonb_agg(jsonb_build_object('type', t, 'count', (select coalesce(sum(n), 0) from private.order_days where type = t and day >= d0)) order by o) from unnest(array['dine_in', 'delivery']) with ordinality u (t, o)),
    'restaurantsByStatus', (select jsonb_agg(jsonb_build_object('status', t, 'count', (select count(*) from public.restaurants where status = t)) order by o) from unnest(array['active', 'pending', 'suspended', 'rejected']) with ordinality u (t, o)),
    'topRestaurants', (select coalesce(jsonb_agg(to_jsonb(x) order by x.orders desc), '[]') from (select d.restaurant_id, r.name, sum(d.done)::bigint orders, sum(d.rev)::bigint revenue
      from private.order_days d join public.restaurants r on r.id = d.restaurant_id where d.day >= d0 group by 1, 2 having sum(d.done) > 0 order by orders desc limit 10) x));
end $$;

-- Activity, notifications, users, settings ------------------------------------------------------------------------------------
create function private.activity_json(a public.activity_logs) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(a) || jsonb_build_object('actor_id', coalesce(a.actor_id::text, 'public'), 'restaurant_name', (select name from public.restaurants where id = a.restaurant_id))
$$;
create function public.platform_activity(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); act text := coalesce(p ->> 'action', 'all'); who text := p ->> 'userId'; res jsonb;
  since timestamptz := case coalesce(p ->> 'period', 'all') when 'today' then private.today()::timestamp at time zone 'Asia/Tashkent' when '7d' then now() - interval '7 days' when '30d' then now() - interval '30 days' else '-infinity' end;
begin
  -- With userId: one administrator's history (admins.view). Without: the whole log.
  if who is null then perform private.require_platform('{activity.view}'); else perform private.require_platform('{admins.view}'); end if;
  with f as (select a.* from public.activity_logs a left join public.restaurants r on r.id = a.restaurant_id where (act = 'all' or a.action = act) and a.created_at >= since
    and (who is null or a.actor_id::text = who or a.entity_id = who)
    and (s = '' or strpos(lower(a.actor_name), s) > 0 or strpos(a.entity_type, s) > 0 or strpos(lower(coalesce(r.name, '')), s) > 0 or strpos(lower(a.metadata::text), s) > 0))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(private.activity_json(a) order by a.created_at desc) from public.activity_logs a
    where a.id in (select id from f order by created_at desc, id limit private.lim(p) offset private.off(p))), '[]')) into res;
  return res;
end $$;
create function public.platform_notifications(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_platform('{notifications.view}');
  return (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]') from (select * from public.notifications order by created_at desc limit 200) n);
end $$;
create function public.platform_notifications_read(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_platform('{notifications.view}');
  update public.notifications set read_at = now() where read_at is null and (not p ? 'id' or id = private.to_uuid(p ->> 'id'));
end $$;
create function public.platform_users(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); ro text := coalesce(p ->> 'role', 'all'); st text := coalesce(p ->> 'status', 'all');
  so text := coalesce(p ->> 'sort', 'created_at'); sign int := case when p ->> 'dir' = 'asc' then 1 else -1 end; res jsonb;
begin
  perform private.require_platform('{users.view}');
  with f as (select u.id, row_number() over (order by case when so = 'name' and sign = 1 then lower(u.full_name) end, case when so = 'name' and sign = -1 then lower(u.full_name) end desc,
      case when so = 'last_sign_in_at' then sign * coalesce(extract(epoch from u.last_sign_in_at), 0) end, case when so = 'created_at' then sign * extract(epoch from u.created_at) end, u.id) rn
    from public.profiles u where (ro = 'all' or u.platform_role = ro) and (st = 'all' or u.status = st) and (s = '' or strpos(lower(u.full_name), s) > 0 or strpos(u.email, s) > 0)),
  pg as (select * from f order by rn limit private.lim(p) offset private.off(p))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(to_jsonb(u) order by pg.rn) from pg join public.profiles u on u.id = pg.id), '[]')) into res;
  return res;
end $$;
create function public.public_branding(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', platform_name, 'slogan', platform_slogan, 'logo_url', platform_logo_url) from public.platform_settings
$$;
create function public.platform_settings_get(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_platform('{settings.manage}'); return (select to_jsonb(s) - 'id' from public.platform_settings s); end $$;
create function public.platform_settings_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.require_platform('{settings.manage}'); i jsonb := p -> 'patch'; keys text[]; s public.platform_settings; brand constant text[] := '{platform_name,platform_slogan,platform_logo_url}';
begin
  select array_agg(k) into keys from jsonb_object_keys(i) k;
  if keys is null or not keys <@ (brand || '{support_email,maintenance_mode}'::text[]) then perform private.fail('rule:invalid_input'); end if;
  if keys && brand and me.platform_role <> 'super_admin' then perform private.fail('forbidden:super_admin_only'); end if;
  update public.platform_settings x set support_email = private.patch_text(i, 'support_email', x.support_email), maintenance_mode = coalesce((i ->> 'maintenance_mode')::boolean, x.maintenance_mode),
    platform_name = private.patch_text(i, 'platform_name', x.platform_name), platform_slogan = private.patch_text(i, 'platform_slogan', x.platform_slogan),
    platform_logo_url = case when i ? 'platform_logo_url' then i ->> 'platform_logo_url' else x.platform_logo_url end where x.id returning * into s;
  perform private.log('settings.updated', 'settings', 'platform', null, jsonb_build_object('fields', keys));
  return to_jsonb(s) - 'id';
end $$;

-- Administrators and invitations ----------------------------------------------------------------------------------------------
create function public.my_permissions(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := private.actor();
begin
  return jsonb_build_object('userId', a.id, 'status', a.status, 'platformRole', a.platform_role, 'platformPerms', private.my_platform(), 'profile', to_jsonb(a),
    'memberships', (select coalesce(jsonb_agg(jsonb_build_object('restaurantId', m.restaurant_id, 'restaurantName', r.name, 'role', m.role, 'perms', private.effective(m.role, a.id, m.restaurant_id)) order by m.created_at), '[]')
      from public.restaurant_members m join public.restaurants r on r.id = m.restaurant_id and r.status = 'active' where m.user_id = a.id and m.status = 'active'));
end $$;
create function private.inv_json(i public.administrator_invitations) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(i) - 'token_hash' || jsonb_build_object('status', case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status end,
    'restaurant_name', (select name from public.restaurants where id = i.restaurant_id))
$$;
create function private.set_overrides(u uuid, rid uuid, r text, want text[]) returns void language plpgsql security definer set search_path = '' as $$
declare base text[] := private.role_defaults(r);
begin
  delete from public.user_permission_overrides where user_id = u and restaurant_id is not distinct from rid;
  if r in ('super_admin', 'restaurant_owner') then return; end if;
  insert into public.user_permission_overrides (user_id, restaurant_id, permission, effect)
    select u, rid, x, 'grant' from (select distinct unnest(want) x) w where not x = any (base)
    union all select u, rid, x, 'revoke' from unnest(base) x where not x = any (want);
end $$;
create function private.valid_perms(perms text[], rid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select perms <@ private.role_defaults(case when rid is null then 'super_admin' else 'restaurant_owner' end)
$$;
create function private.perm_array(v jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct x), '{}') from jsonb_array_elements_text(case when jsonb_typeof(v) = 'array' then v else '[]' end) x
$$;

create function public.admins_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); ro text := coalesce(p ->> 'role', 'all'); st text := coalesce(p ->> 'status', 'all'); res jsonb;
begin
  perform private.require_platform('{admins.view}');
  with f as (
    select x.*, u.full_name from (
      select id uid, platform_role role, null::uuid rid, null::uuid mid from public.profiles where platform_role in ('super_admin', 'platform_admin')
      union all select user_id, role, restaurant_id, id from public.restaurant_members) x join public.profiles u on u.id = x.uid
    where (ro = 'all' or x.role = ro) and (st = 'all' or u.status = st) and (s = '' or strpos(lower(u.full_name), s) > 0 or strpos(u.email, s) > 0)
  ), pg as (select * from f order by full_name, uid, mid nulls first limit private.lim(p) offset private.off(p))
  select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(to_jsonb(u) || jsonb_build_object('role', pg.role, 'restaurant_id', pg.rid, 'member_id', pg.mid,
      'restaurant_name', (select name from public.restaurants where id = pg.rid), 'permissions', private.effective(pg.role, u.id, pg.rid)) order by pg.full_name, pg.uid, pg.mid nulls first)
    from pg join public.profiles u on u.id = pg.uid), '[]')) into res;
  return res;
end $$;

create function public.invite_create(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.actor(); i jsonb := p -> 'input'; mail text := lower(btrim(coalesce(i ->> 'email', ''))); ro text := i ->> 'role'; rid uuid := private.to_uuid(i ->> 'restaurantId');
  perms text[] := private.perm_array(i -> 'permissions'); extra text[]; token text := private.new_token(); inv public.administrator_invitations; cap int;
begin
  if ro is null or ro not in ('platform_admin', 'restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff') or (ro = 'platform_admin') <> (rid is null) or not private.valid_perms(perms, rid)
  then perform private.fail('rule:invalid_input'); end if;
  if not private.can_invite(ro, rid) then perform private.fail('forbidden:invite_role'); end if;
  if rid is not null then
    select pl.max_employees into cap from public.restaurants r join public.subscription_plans pl on pl.id = r.plan_id where r.id = rid and r.status = 'active' for update of r;
    if not found then perform private.fail('rule:restaurant_not_active'); end if;
    if cap is not null and ro <> 'restaurant_owner' and (select count(*) from public.restaurant_members where restaurant_id = rid and role <> 'restaurant_owner')
      + (select count(*) from public.administrator_invitations where restaurant_id = rid and role <> 'restaurant_owner' and status = 'pending' and expires_at > now()) >= cap
    then perform private.fail('rule:plan_limit'); end if;
  end if;
  select coalesce(array_agg(x), '{}') into extra from unnest(perms) x where not x = any (private.role_defaults(ro));
  if not private.can_grant(extra, rid, ro) then perform private.fail('forbidden:grant'); end if;
  if exists (select 1 from public.profiles u where u.email = mail and u.status <> 'suspended' and case when rid is null then u.platform_role in ('platform_admin', 'super_admin')
    else exists (select 1 from public.restaurant_members m where m.user_id = u.id and m.restaurant_id = rid and m.role = ro) end) then perform private.fail('rule:already_admin'); end if;
  perform pg_advisory_xact_lock(hashtextextended('invite:' || mail, 0));
  if exists (select 1 from public.administrator_invitations where email = mail and role = ro and restaurant_id is not distinct from rid and status = 'pending' and expires_at > now())
  then perform private.fail('rule:duplicate_invitation'); end if;
  insert into public.administrator_invitations (email, role, restaurant_id, permissions, token_hash, invited_by, invited_by_name, expires_at)
    values (mail, ro, rid, perms, private.sha(token), me.id, me.full_name, now() + interval '7 days') returning * into inv;
  perform private.log('admin.invited', 'invitation', inv.id::text, rid, jsonb_build_object('email', mail, 'role', ro));
  return jsonb_build_object('invitation', private.inv_json(inv), 'token', token);
end $$;
create function public.invites_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', ''))); st text := coalesce(p ->> 'status', 'all'); every boolean; scope uuid[]; res jsonb;
begin
  perform private.actor();
  every := 'admins.view' = any (private.my_platform());
  scope := array(select m.restaurant_id from public.restaurant_members m where m.user_id = auth.uid() and 'staff.manage' = any (private.my_rest(m.restaurant_id)));
  if not every and cardinality(scope) = 0 then perform private.fail('forbidden:invitations_view'); end if;
  with f as (select private.inv_json(i) j, i.created_at from public.administrator_invitations i left join public.restaurants r on r.id = i.restaurant_id
    where (every or i.restaurant_id = any (scope)) and (s = '' or strpos(i.email, s) > 0 or strpos(lower(i.invited_by_name), s) > 0 or strpos(lower(coalesce(r.name, '')), s) > 0)),
  g as (select * from f where st = 'all' or j ->> 'status' = st)
  select jsonb_build_object('total', (select count(*) from g), 'items', coalesce((select jsonb_agg(x.j order by x.created_at desc) from
    (select * from g order by created_at desc limit private.lim(p) offset private.off(p)) x), '[]')) into res;
  return res;
end $$;
-- action: revoke | resend. Resending rotates the token, so the previous link stops working.
create function public.invite_change(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare inv public.administrator_invitations; token text := private.new_token(); act text := p ->> 'action';
begin
  perform private.actor();
  select * into inv from public.administrator_invitations where id = private.to_uuid(p ->> 'id') for update;
  if not found then perform private.fail('rule:not_found'); end if;
  if not private.can_invite(inv.role, inv.restaurant_id) then perform private.fail('forbidden:invite_role'); end if;
  if inv.status <> 'pending' or inv.expires_at <= now() then perform private.fail('rule:not_pending'); end if;
  if act = 'revoke' then
    update public.administrator_invitations set status = 'revoked', revoked_at = now() where id = inv.id returning * into inv;
  elsif act = 'resend' then
    update public.administrator_invitations set token_hash = private.sha(token), expires_at = now() + interval '7 days' where id = inv.id returning * into inv;
  else perform private.fail('rule:invalid_input'); end if;
  perform private.log(case act when 'revoke' then 'admin.invitation_revoked' else 'admin.invitation_resent' end, 'invitation', inv.id::text, inv.restaurant_id, jsonb_build_object('email', inv.email, 'role', inv.role));
  return jsonb_build_object('invitation', private.inv_json(inv)) || case act when 'resend' then jsonb_build_object('token', token) else '{}'::jsonb end;
end $$;
create function private.find_invite(token text) returns public.administrator_invitations language plpgsql security definer set search_path = '' as $$
declare i public.administrator_invitations;
begin
  select * into i from public.administrator_invitations where token_hash = private.sha(coalesce(token, '')) for update;
  if not found then perform private.fail('invitation:not_found'); end if;
  if i.status = 'accepted' then perform private.fail('invitation:used'); end if;
  if i.status = 'revoked' then perform private.fail('invitation:revoked'); end if;
  if i.status = 'expired' or i.expires_at <= now() then perform private.fail('invitation:expired'); end if;
  return i;
end $$;
create function public.public_invite(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.administrator_invitations := private.find_invite(p ->> 'token');
begin
  return jsonb_build_object('email', i.email, 'role', i.role, 'restaurant_name', (select name from public.restaurants where id = i.restaurant_id), 'expires_at', i.expires_at, 'status', 'pending');
end $$;
-- Needs a signed-in account whose CONFIRMED email equals the invited one: holding the link alone is not enough.
create function public.invite_accept(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.actor(); i public.administrator_invitations := private.find_invite(p ->> 'token'); nm text := left(btrim(coalesce(p ->> 'fullName', '')), 80);
begin
  if not exists (select 1 from auth.users u where u.id = me.id and lower(u.email) = i.email and u.email_confirmed_at is not null) then perform private.fail('rule:invite_email_mismatch'); end if;
  if me.platform_role = 'super_admin' then perform private.fail('rule:already_admin'); end if;
  if i.restaurant_id is not null and exists (select 1 from public.restaurant_members where restaurant_id = i.restaurant_id and user_id = me.id and role = 'restaurant_owner')
  then perform private.fail('rule:already_admin'); end if;
  update public.profiles set full_name = case when length(nm) >= 2 then nm else full_name end, platform_role = case when i.role = 'platform_admin' then 'platform_admin' else platform_role end where id = me.id;
  if i.restaurant_id is not null then
    insert into public.restaurant_members (restaurant_id, user_id, role) values (i.restaurant_id, me.id, i.role) on conflict (restaurant_id, user_id) do update set role = excluded.role, status = 'active';
    if i.role = 'restaurant_owner' then update public.restaurants set owner_id = me.id where id = i.restaurant_id and owner_id is null; end if;
  end if;
  perform private.set_overrides(me.id, i.restaurant_id, i.role, i.permissions);
  update public.administrator_invitations set status = 'accepted', accepted_at = now() where id = i.id;
  perform private.log('admin.invitation_accepted', 'profile', me.id::text, i.restaurant_id, jsonb_build_object('email', i.email, 'role', i.role));
end $$;

-- action: suspend | reactivate. Account-wide, so the caller must be allowed to manage EVERY role the target holds.
create function public.admin_set_status(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u public.profiles; n int; ok boolean; nxt text := case p ->> 'action' when 'suspend' then 'suspended' when 'reactivate' then 'active' end; why text := left(btrim(coalesce(p ->> 'reason', '')), 300);
begin
  perform private.actor();
  select * into u from public.profiles where id = private.to_uuid(p ->> 'userId') for update;
  if not found or nxt is null then perform private.fail('rule:not_found'); end if;
  select count(*), bool_and(private.can_manage(u.id, t.r, t.rid)) into n, ok from (
    select u.platform_role r, null::uuid rid where u.platform_role in ('super_admin', 'platform_admin')
    union all select m.role, m.restaurant_id from public.restaurant_members m where m.user_id = u.id and m.status <> 'suspended') t;
  if n = 0 or ok is not true then perform private.fail('forbidden:manage_user'); end if;
  if nxt = 'suspended' and length(why) < 5 then perform private.fail('rule:reason_required'); end if;
  if nxt = 'suspended' and u.status <> 'active' then perform private.fail('rule:not_active'); end if;
  if nxt = 'active' and u.status <> 'suspended' then perform private.fail('rule:not_suspended'); end if;
  update public.profiles set status = nxt where id = u.id;
  perform private.log(case nxt when 'active' then 'admin.reactivated' else 'admin.suspended' end, 'profile', u.id::text, null,
    jsonb_build_object('name', u.full_name) || case nxt when 'suspended' then jsonb_build_object('reason', why) else '{}'::jsonb end);
end $$;
create function public.admin_set_permissions(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u public.profiles; ro text; rid uuid := private.to_uuid(p ->> 'restaurantId'); want text[] := private.perm_array(p -> 'permissions'); cur text[]; added text[]; removed text[];
begin
  perform private.actor();
  if rid is null and p ->> 'restaurantId' is not null then perform private.fail('rule:not_found'); end if;
  select * into u from public.profiles where id = private.to_uuid(p ->> 'userId') for update;
  if rid is null then ro := nullif(u.platform_role, 'customer'); else select role into ro from public.restaurant_members where user_id = u.id and restaurant_id = rid; end if;
  if ro is null then perform private.fail('rule:not_found'); end if;
  if not private.can_manage(u.id, ro, rid) then perform private.fail('forbidden:manage_user'); end if;
  if ro in ('restaurant_owner', 'super_admin') then perform private.fail('rule:fixed_role'); end if;
  if not private.valid_perms(want, rid) then perform private.fail('rule:invalid_input'); end if;
  cur := private.effective(ro, u.id, rid);
  added := array(select unnest(want) except select unnest(cur)); removed := array(select unnest(cur) except select unnest(want));
  if not private.can_grant(added, rid, ro) then perform private.fail('forbidden:grant'); end if; -- removing is never an escalation
  perform private.set_overrides(u.id, rid, ro, want);
  perform private.log('admin.permissions_updated', 'profile', u.id::text, rid, jsonb_build_object('name', u.full_name, 'role', ro, 'added', added, 'removed', removed));
end $$;
create function public.admin_remove_member(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare m public.restaurant_members;
begin
  perform private.actor();
  select * into m from public.restaurant_members where id = private.to_uuid(p ->> 'memberId');
  if not found then perform private.fail('rule:not_found'); end if;
  perform 1 from public.restaurants where id = m.restaurant_id for update; -- two owners cannot remove each other at the same moment
  if not private.can_manage(m.user_id, m.role, m.restaurant_id) then perform private.fail('forbidden:manage_user'); end if;
  if m.role = 'restaurant_owner' and not exists (select 1 from public.restaurant_members x where x.id <> m.id and x.restaurant_id = m.restaurant_id and x.role = 'restaurant_owner' and x.status = 'active')
  then perform private.fail('rule:last_owner'); end if;
  delete from public.restaurant_members where id = m.id;
  delete from public.user_permission_overrides where user_id = m.user_id and restaurant_id = m.restaurant_id;
  update public.restaurants r set owner_id = (select x.user_id from public.restaurant_members x where x.restaurant_id = r.id and x.role = 'restaurant_owner' order by x.created_at limit 1)
    where r.id = m.restaurant_id and r.owner_id = m.user_id;
  perform private.log('admin.membership_removed', 'profile', m.user_id::text, m.restaurant_id, jsonb_build_object('name', (select full_name from public.profiles where id = m.user_id), 'role', m.role));
end $$;
create function public.invitable_restaurants(p jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := lower(btrim(coalesce(p ->> 'search', '')));
begin
  perform private.actor();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.name), '[]') from (select r.id, r.name from public.restaurants r
    where r.status = 'active' and (s = '' or strpos(lower(r.name), s) > 0) and private.can_invite('waiter', r.id) order by r.name limit 50) x);
end $$;

-- Execution rights: nothing is callable by default. Guests reach only public_*; signed-in users reach every API function (each one checks the caller).
revoke execute on all functions in schema private from public;
revoke execute on all functions in schema public from public, anon, authenticated;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and pg_get_function_identity_arguments(p.oid) = 'p jsonb' loop
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname like 'public\_%' then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
-- Row Level Security and storage policies run as the caller, so these helpers must be executable (the private schema is not exposed by the API).
grant usage on schema private to authenticated;
grant execute on function private.my_rids(text[]), private.my_platform(), private.can_write_path(text) to authenticated;
