-- Authorization. Two layers:
--   1. The browser has NO insert/update/delete rights on any table. Every change goes through a SECURITY DEFINER function that resolves the
--      caller from the JWT (auth.uid()) and re-checks membership and permission.
--   2. Row Level Security limits what can be read directly (and what Realtime delivers).
-- Error protocol for the client: 'forbidden:<why>', 'rule:<code>', 'invitation:<reason>'.

create function private.fail(msg text) returns void language plpgsql set search_path = '' as $$ begin raise exception '%', msg; end $$;
create function private.to_uuid(v text) returns uuid language sql immutable set search_path = '' as $$
  select case when v ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then v::uuid end
$$;
create function private.sha(v text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(v, 'UTF8')), 'hex')
$$;
create function private.new_token() returns text language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

-- A user who enrolled an MFA factor must have completed it in this session (aal2).
create function private.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
-- Platform role of the caller; null when signed out, suspended or missing the second factor.
create function private.my_role() returns text language sql stable security definer set search_path = '' as $$
  select p.platform_role from public.profiles p where p.id = auth.uid() and p.status = 'active' and private.mfa_ok()
$$;
create function private.actor() returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles;
begin
  select * into a from public.profiles p where p.id = auth.uid() and p.status = 'active';
  if not found then perform private.fail('forbidden:not_signed_in_or_suspended'); end if;
  if not private.mfa_ok() then perform private.fail('forbidden:mfa_required'); end if;
  return a;
end $$;

-- Role defaults + grants - revokes. Owner and super_admin cannot be reduced.
create function private.effective(r text, u uuid, rid uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.p order by s.p), '{}') from (
    select rp.permission p from public.role_permissions rp where rp.role = r
    union select o.permission from public.user_permission_overrides o where o.user_id = u and o.restaurant_id is not distinct from rid and o.effect = 'grant'
  ) s
  where r in ('super_admin', 'restaurant_owner') or not exists (
    select 1 from public.user_permission_overrides o where o.user_id = u and o.restaurant_id is not distinct from rid and o.effect = 'revoke' and o.permission = s.p)
$$;
create function private.role_defaults(r text) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(permission order by permission), '{}') from public.role_permissions where role = r
$$;
create function private.my_platform() returns text[] language sql stable security definer set search_path = '' as $$
  select case when private.my_role() in ('super_admin', 'platform_admin') then private.effective(private.my_role(), auth.uid(), null) else '{}'::text[] end
$$;
create function private.my_member_role(rid uuid) returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.restaurant_members m where m.restaurant_id = rid and m.user_id = auth.uid() and m.status = 'active' and private.my_role() is not null
$$;
create function private.my_rest(rid uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select case
    when private.my_role() = 'super_admin' then private.role_defaults('restaurant_owner')
    when private.my_member_role(rid) is null or not exists (select 1 from public.restaurants r where r.id = rid and r.status = 'active') then '{}'::text[]
    else private.effective(private.my_member_role(rid), auth.uid(), rid) end
$$;

-- Both guards take a list of permissions; holding ANY of them is enough ('{}' = being staff / a member is enough).
create function private.require_platform(perms text[] default '{}') returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := private.actor();
begin
  if a.platform_role not in ('super_admin', 'platform_admin') then perform private.fail('forbidden:platform_only'); end if;
  if cardinality(perms) > 0 and not private.my_platform() && perms then perform private.fail('forbidden:' || array_to_string(perms, '|')); end if;
  return a;
end $$;
-- The restaurant id sent by the browser is only a selector: membership and permission are verified here.
create function private.require_rest(rid uuid, perms text[] default '{}') returns public.restaurants language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := private.actor(); r public.restaurants;
begin
  select * into r from public.restaurants x where x.id = rid;
  if not found then perform private.fail('forbidden:restaurant'); end if;
  if a.platform_role <> 'super_admin' and (r.status <> 'active' or private.my_member_role(rid) is null) then perform private.fail('forbidden:not_member'); end if;
  if cardinality(perms) > 0 and not private.my_rest(rid) && perms then perform private.fail('forbidden:' || array_to_string(perms, '|')); end if;
  return r;
end $$;

create function private.can_invite(r text, rid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(r <> 'super_admin' and (
    private.my_role() = 'super_admin'
    or ('admins.invite' = any (private.my_platform()) and r in ('restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff'))
    or (r not in ('platform_admin', 'restaurant_owner') and private.my_member_role(rid) = 'restaurant_owner')
    or (r in ('waiter', 'kitchen_staff') and private.my_member_role(rid) = 'restaurant_manager' and 'staff.manage' = any (private.my_rest(rid)))), false)
$$;
create function private.can_manage(target uuid, r text, rid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() is not null and target <> auth.uid() and r <> 'super_admin' and (
    private.my_role() = 'super_admin'
    or (r <> 'platform_admin' and (
      'admins.manage' = any (private.my_platform())
      or (r <> 'restaurant_owner' and private.my_member_role(rid) = 'restaurant_owner')
      or (r in ('waiter', 'kitchen_staff') and private.my_member_role(rid) = 'restaurant_manager' and 'staff.manage' = any (private.my_rest(rid)))))), false)
$$;
-- Nobody can hand out a permission they do not hold themselves.
create function private.can_grant(perms text[], rid uuid, r text) returns boolean language sql stable security definer set search_path = '' as $$
  select cardinality(perms) = 0 or coalesce(perms <@ case
    when r = 'super_admin' then '{}'::text[]
    when rid is null then case when r <> 'platform_admin' then '{}'::text[] else private.my_platform() end
    else private.my_rest(rid) end, false)
$$;

create function private.log(act text, etype text, eid text, rid uuid, meta jsonb default '{}') returns void language sql security definer set search_path = '' as $$
  insert into public.activity_logs (actor_id, actor_name, action, entity_type, entity_id, restaurant_id, metadata)
  values (auth.uid(), coalesce((select p.full_name from public.profiles p where p.id = auth.uid()), 'Mehmon'), act, etype, eid, rid, meta)
$$;
create function private.rate_limit(what text, max_hits int, span interval) returns void language plpgsql security definer set search_path = '' as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb; k text;
begin
  k := what || ':' || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), 'unknown');
  perform pg_advisory_xact_lock(hashtextextended(k, 0));
  delete from private.rate_hits where at < now() - interval '1 day';
  if (select count(*) from private.rate_hits where key = k and at > now() - span) >= max_hits then perform private.fail('rule:rate_limited'); end if;
  insert into private.rate_hits (key) values (k);
end $$;

-- Every new account is a plain customer. Role data inside user metadata is ignored on purpose.
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name) values (new.id, lower(new.email), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
create function private.handle_user_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email), last_sign_in_at = new.last_sign_in_at where id = new.id;
  return new;
end $$;
create trigger on_auth_user_updated after update of email, last_sign_in_at on auth.users for each row execute function private.handle_user_update();

-- One-time bootstrap. Not reachable from the API: run it in the SQL editor after that person has signed up and confirmed the email.
create function private.bootstrap_super_admin(admin_email text) returns void language plpgsql set search_path = '' as $$
begin
  lock table public.profiles in share row exclusive mode;
  if exists (select 1 from public.profiles where platform_role = 'super_admin') then raise exception 'A super admin already exists'; end if;
  update public.profiles p set platform_role = 'super_admin' from auth.users u
    where u.id = p.id and lower(u.email) = lower(admin_email) and u.email_confirmed_at is not null;
  if not found then raise exception 'No confirmed user with this email'; end if;
end $$;

-- Row Level Security ----------------------------------------------------------------------------------------------------------
-- Restaurants where the caller holds any of `perms` ('{}' = any active membership). Evaluated once per query.
create function private.my_rids(perms text[] default '{}') returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.id from public.restaurants r where private.my_role() = 'super_admin'
  union
  select m.restaurant_id from public.restaurant_members m join public.restaurants r on r.id = m.restaurant_id and r.status = 'active'
  where m.user_id = auth.uid() and m.status = 'active' and private.my_role() is not null
    and (cardinality(perms) = 0 or private.effective(m.role, m.user_id, m.restaurant_id) && perms)
$$;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
alter table private.rate_hits enable row level security;
-- Hashes are never readable, not even by staff who may read the row.
revoke select on public.administrator_invitations, public.orders from authenticated;
grant select (id, email, role, restaurant_id, permissions, status, invited_by, invited_by_name, expires_at, created_at, accepted_at, revoked_at)
  on public.administrator_invitations to authenticated;
grant select (id, number, restaurant_id, type, table_id, customer_name, customer_phone, delivery_address, delivery_instructions, notes, status, subtotal, discount,
  promotion_id, delivery_fee, total, cancel_reason, created_by, created_at, updated_at) on public.orders to authenticated;

create policy own_or_admin on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.my_platform() && '{users.view,admins.view}'));
create policy readable on public.role_permissions for select to authenticated using (true);
create policy staff on public.subscription_plans for select to authenticated
  using ((select private.my_platform() && '{subscriptions.view,restaurants.view}'));
create policy admin on public.platform_settings for select to authenticated using ((select 'settings.manage' = any (private.my_platform())));
create policy member on public.restaurants for select to authenticated
  using (id in (select private.my_rids()) or (select 'restaurants.view' = any (private.my_platform())));
create policy own_or_staff on public.restaurant_members for select to authenticated
  using (user_id = (select auth.uid()) or restaurant_id in (select private.my_rids('{staff.manage}')) or (select 'admins.view' = any (private.my_platform())));
create policy own_or_staff on public.user_permission_overrides for select to authenticated
  using (user_id = (select auth.uid()) or restaurant_id in (select private.my_rids('{staff.manage}')) or (select 'admins.view' = any (private.my_platform())));
create policy staff on public.administrator_invitations for select to authenticated
  using (restaurant_id in (select private.my_rids('{staff.manage}')) or (select 'admins.view' = any (private.my_platform())));
create policy reviewer on public.restaurant_applications for select to authenticated using ((select 'applications.review' = any (private.my_platform())));
create policy staff on public.subscriptions for select to authenticated
  using (restaurant_id in (select private.my_rids('{settings.manage}')) or (select 'subscriptions.view' = any (private.my_platform())));
create policy admin on public.notifications for select to authenticated using ((select 'notifications.view' = any (private.my_platform())));
create policy admin on public.activity_logs for select to authenticated using ((select 'activity.view' = any (private.my_platform())));
create policy member on public.categories for select to authenticated using (restaurant_id in (select private.my_rids()));
create policy member on public.products for select to authenticated using (restaurant_id in (select private.my_rids()));
create policy member on public.promotions for select to authenticated using (restaurant_id in (select private.my_rids()));
create policy staff on public.tables for select to authenticated using (restaurant_id in (select private.my_rids('{tables.view,tables.manage,orders.manage}')));
create policy staff on public.customers for select to authenticated using (restaurant_id in (select private.my_rids('{customers.view}')));
create policy staff on public.delivery_addresses for select to authenticated using (restaurant_id in (select private.my_rids('{customers.view}')));
create policy staff on public.orders for select to authenticated using (restaurant_id in (select private.my_rids('{orders.view,kitchen.view}')));
create policy staff on public.order_items for select to authenticated using (restaurant_id in (select private.my_rids('{orders.view,kitchen.view}')));
create policy staff on public.order_status_history for select to authenticated using (restaurant_id in (select private.my_rids('{orders.view,kitchen.view}')));
create policy staff on public.payments for select to authenticated using (restaurant_id in (select private.my_rids('{analytics.view}')));

-- Storage ---------------------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('media', 'media', true, 409600, array['image/webp']) on conflict (id) do nothing;
-- logo/cover need branding.manage, dishes need menu.manage, both only inside the caller's own restaurant folder.
create function private.can_write_path(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when path = 'platform/logo.webp' then coalesce(private.my_role() = 'super_admin', false)
    when path ~ '^restaurants/[0-9a-f-]{36}/(logo|cover)\.webp$' then 'branding.manage' = any (private.my_rest(private.to_uuid(split_part(path, '/', 2))))
    when path ~ '^restaurants/[0-9a-f-]{36}/products/[a-z0-9-]{8,64}\.webp$' then 'menu.manage' = any (private.my_rest(private.to_uuid(split_part(path, '/', 2))))
    else false end
$$;
create policy nexora_media_select on storage.objects for select to authenticated using (bucket_id = 'media' and private.can_write_path(name));
create policy nexora_media_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and private.can_write_path(name));
create policy nexora_media_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and private.can_write_path(name)) with check (bucket_id = 'media' and private.can_write_path(name));
create policy nexora_media_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and private.can_write_path(name));

-- Realtime: staff get row changes filtered by the RLS policies above. Guests only get a content-free ping on their own order's topic.
alter publication supabase_realtime add table public.orders, public.tables;
create function private.ping_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'order:' || new.id, false);
  return null;
end $$;
create trigger ping_order after update of status on public.orders for each row execute function private.ping_order();
