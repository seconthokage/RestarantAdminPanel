-- Approving an application now returns the owner invitation and its raw token once, so the reviewer can hand the link over at once.
-- Same logic as in 20261219000004_platform_api.sql otherwise. Safe to run more than once. Deploy together with the new frontend.
create or replace function public.platform_application_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.require_platform('{applications.review}'); a public.restaurant_applications; r public.restaurants; base text; sl text; n int := 1; free uuid; tok text := private.new_token(); inv public.administrator_invitations;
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
    values (a.email, 'restaurant_owner', r.id, private.role_defaults('restaurant_owner'), private.sha(tok), me.id, me.full_name, now() + interval '7 days') returning * into inv;
  update public.restaurant_applications set status = 'approved', reviewed_by = me.id, reviewed_at = now() where id = a.id;
  perform private.log('restaurant.approved', 'restaurant', r.id::text, r.id, jsonb_build_object('name', r.name));
  return jsonb_build_object('restaurant', private.rest_json(r), 'invitation', private.inv_json(inv), 'token', tok);
end $$;
grant execute on function public.platform_application_approve(jsonb) to authenticated;
