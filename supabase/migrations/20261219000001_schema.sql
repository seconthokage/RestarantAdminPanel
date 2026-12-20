-- NEXORA schema. Money = whole UZS (bigint). Every restaurant-owned row carries restaurant_id; composite foreign keys make it
-- impossible for a product, order or item to point at another restaurant's category, table or order.
create schema if not exists private;
revoke all on schema private from public;

-- Validation helpers used by CHECK constraints --------------------------------------------------------------------------------
create function private.valid_hours(h jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(h) = 'object'
    and (select count(*) from jsonb_object_keys(h)) = 7
    and coalesce((select bool_and(coalesce(
          jsonb_typeof(h -> d) = 'object' and jsonb_typeof(h -> d -> 'closed') = 'boolean'
          and h -> d ->> 'open' ~ '^([01]\d|2[0-3]):[0-5]\d$' and h -> d ->> 'close' ~ '^([01]\d|2[0-3]):[0-5]\d$'
          and ((h -> d ->> 'closed')::boolean or (h -> d ->> 'close') > (h -> d ->> 'open')), false))
        from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d), false)
$$;
create function private.int_between(v jsonb, lo bigint, hi bigint) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(v) = 'number' and v::text ~ '^\d{1,12}$' then (v::text)::bigint between lo and hi end, false)
$$;
create function private.valid_delivery(d jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(d) = 'object' and jsonb_typeof(d -> 'enabled') = 'boolean' and private.int_between(d -> 'fee', 0, 1000000)
    and private.int_between(d -> 'min_order', 0, 10000000) and private.int_between(d -> 'radius_km', 1, 100)
    and private.int_between(d -> 'eta_minutes', 5, 240), false)
$$;
create function private.valid_social(s jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(s) <> 'object' then false else not exists (
    select 1 from jsonb_each(s) e where e.key not in ('instagram', 'telegram', 'facebook') or jsonb_typeof(e.value) <> 'string'
      or length(e.value #>> '{}') > 200 or (e.value #>> '{}' <> '' and e.value #>> '{}' !~ '^https?://[^\s]+$')) end
$$;
create function private.default_hours() returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_object_agg(d, '{"open":"10:00","close":"22:00","closed":false}'::jsonb) from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d
$$;

-- Identity --------------------------------------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 80),
  email text not null,
  phone text not null default '' check (length(phone) <= 20),
  avatar_url text,
  platform_role text not null default 'customer' check (platform_role in ('super_admin', 'platform_admin', 'customer')),
  status text not null default 'active' check (status in ('active', 'suspended', 'invited')),
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);
create unique index profiles_email_key on public.profiles (lower(email));

create table public.role_permissions (
  role text not null check (role in ('super_admin', 'platform_admin', 'restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff')),
  permission text not null,
  primary key (role, permission)
);
insert into public.role_permissions (role, permission)
  select 'super_admin', unnest(array['restaurants.view','restaurants.manage','applications.review','users.view','admins.view','admins.invite','admins.manage',
    'subscriptions.view','subscriptions.manage','analytics.view','activity.view','notifications.view','settings.manage','support.access'])
  union all
  select 'restaurant_owner', unnest(array['orders.view','orders.manage','kitchen.view','kitchen.update','menu.manage','categories.manage','tables.view','tables.manage',
    'staff.manage','customers.view','analytics.view','promotions.manage','settings.manage','branding.manage'])
  union all select 'waiter', unnest(array['orders.view', 'orders.manage', 'tables.view'])
  union all select 'kitchen_staff', unnest(array['kitchen.view', 'kitchen.update']);

-- Platform --------------------------------------------------------------------------------------------------------------------
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null constraint plans_code_key unique check (code ~ '^[a-z0-9_-]{2,40}$'),
  name text not null check (length(btrim(name)) between 1 and 60),
  price_monthly bigint not null check (price_monthly between 0 and 1000000000),
  duration_days int not null default 30 check (duration_days between 1 and 3650),
  max_restaurants int check (max_restaurants >= 0),
  max_employees int check (max_employees >= 0),
  max_products int check (max_products >= 0),
  features text[] not null default '{}',
  is_active boolean not null default true,
  sort_order int not null default 0
);
insert into public.subscription_plans (code, name, price_monthly, max_restaurants, max_employees, max_products, features, sort_order) values
  ('free', 'Free', 0, 1, 3, 30, '{basic_menu,qr_menu}', 1),
  ('starter', 'Starter', 199000, 1, 10, 150, '{basic_menu,qr_menu,kitchen_screen}', 2),
  ('pro', 'Pro', 499000, 3, 40, 600, '{basic_menu,qr_menu,kitchen_screen,analytics,promotions}', 3),
  ('enterprise', 'Enterprise', 1290000, 20, 500, 5000, '{basic_menu,qr_menu,kitchen_screen,analytics,promotions,priority_support}', 4);

create table public.platform_settings (
  id boolean primary key default true check (id),
  support_email text not null default 'support@nexora.uz' check (length(support_email) <= 160),
  default_currency text not null default 'UZS' check (default_currency = 'UZS'),
  maintenance_mode boolean not null default false,
  platform_name text not null default 'NEXORA' check (length(btrim(platform_name)) between 2 and 30),
  platform_slogan text not null default 'One Platform. Every Restaurant.' check (length(platform_slogan) <= 60),
  platform_logo_url text check (platform_logo_url ~ '^platform/logo\.webp(\?v=\d+)?$')
);
insert into public.platform_settings default values;

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 60),
  slug text not null constraint restaurants_slug_key unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  -- Images are stored as bucket paths (never external URLs) and must live under this restaurant's own folder.
  logo_url text,
  cover_image_url text,
  description text not null default '' check (length(description) <= 300),
  primary_color text not null default '#263C2D' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text not null default '#F8F6F0' check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  address text not null default '' check (length(address) <= 200),
  phone text not null default '' check (phone ~ '^(\+998\d{9})?$'),
  email text not null default '' check (length(email) <= 160 and (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  opening_hours jsonb not null default private.default_hours() check (private.valid_hours(opening_hours)),
  delivery jsonb not null default '{"enabled":true,"fee":15000,"min_order":50000,"radius_km":7,"eta_minutes":45}' check (private.valid_delivery(delivery)),
  notifications jsonb not null default '{"order_sound":true,"email_on_order":false}'
    check (jsonb_typeof(notifications -> 'order_sound') is not distinct from 'boolean' and jsonb_typeof(notifications -> 'email_on_order') is not distinct from 'boolean'),
  social_links jsonb not null default '{}' check (private.valid_social(social_links)),
  status text not null default 'active' check (status in ('pending', 'active', 'suspended', 'rejected')),
  category text not null default '' check (length(category) <= 60),
  owner_id uuid references public.profiles (id) on delete set null,
  plan_id uuid not null references public.subscription_plans (id),
  next_order_number int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (logo_url ~ ('^restaurants/' || id || '/logo\.webp(\?v=\d+)?$')),
  check (cover_image_url ~ ('^restaurants/' || id || '/cover\.webp(\?v=\d+)?$'))
);
create index restaurants_status_idx on public.restaurants (status);
create index restaurants_owner_idx on public.restaurants (owner_id);
create index restaurants_plan_idx on public.restaurants (plan_id);

create table public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff')),
  status text not null default 'active' check (status in ('active', 'suspended', 'invited')),
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);
create index restaurant_members_user_idx on public.restaurant_members (user_id);

create table public.user_permission_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid references public.restaurants (id) on delete cascade, -- null = platform scope
  permission text not null,
  effect text not null check (effect in ('grant', 'revoke')),
  unique nulls not distinct (user_id, restaurant_id, permission)
);

create table public.administrator_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null check (role in ('platform_admin', 'restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff')),
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  permissions text[] not null default '{}',
  token_hash text not null unique, -- SHA-256 only; the raw token is shown once and never stored
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references public.profiles (id) on delete set null,
  invited_by_name text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  revoked_at timestamptz,
  check ((role = 'platform_admin') = (restaurant_id is null))
);
create index invitations_restaurant_idx on public.administrator_invitations (restaurant_id);
create index invitations_email_idx on public.administrator_invitations (email);

create table public.restaurant_applications (
  id uuid primary key default gen_random_uuid(),
  restaurant_name text not null check (length(btrim(restaurant_name)) between 2 and 60),
  owner_name text not null check (length(btrim(owner_name)) between 2 and 80),
  email text not null check (email = lower(email) and length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null check (phone ~ '^\+998\d{9}$'),
  city text not null check (length(btrim(city)) between 2 and 60),
  address text not null check (length(address) <= 130),
  category text not null check (length(btrim(category)) between 2 and 60),
  message text not null default '' check (length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index applications_status_idx on public.restaurant_applications (status, created_at desc);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'cancelled')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null
);
create index subscriptions_plan_idx on public.subscriptions (plan_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'danger')),
  read_at timestamptz,
  link text,
  created_at timestamptz not null default now()
);
create index notifications_created_idx on public.notifications (created_at desc);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid, -- null = guest; no foreign key so the audit trail survives account deletion
  actor_name text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  restaurant_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index activity_created_idx on public.activity_logs (created_at desc);
create index activity_restaurant_idx on public.activity_logs (restaurant_id, created_at desc);
create index activity_actor_idx on public.activity_logs (actor_id, created_at desc);

-- Restaurant data -------------------------------------------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 40),
  sort_order int not null default 0,
  is_active boolean not null default true,
  unique (restaurant_id, id)
);
create unique index categories_name_key on public.categories (restaurant_id, lower(name));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid not null,
  name text not null check (length(btrim(name)) between 2 and 80),
  description text not null default '' check (length(description) <= 300),
  price bigint not null check (price between 1 and 100000000),
  image_url text,
  is_available boolean not null default true,
  is_popular boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (restaurant_id, category_id) references public.categories (restaurant_id, id),
  check (image_url ~ ('^restaurants/' || restaurant_id || '/products/[a-z0-9-]{8,64}\.webp(\?v=\d+)?$'))
);
create index products_restaurant_idx on public.products (restaurant_id, category_id);

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 30),
  capacity int not null check (capacity between 1 and 30),
  status text not null default 'available' check (status in ('available', 'occupied', 'reserved', 'cleaning')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, id)
);
create unique index tables_name_key on public.tables (restaurant_id, lower(name));

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 60),
  description text not null default '' check (length(description) <= 200),
  discount_percent int not null check (discount_percent between 1 and 90),
  min_order bigint not null default 0 check (min_order between 0 and 10000000),
  order_type text not null default 'all' check (order_type in ('all', 'dine_in', 'delivery')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index promotions_restaurant_idx on public.promotions (restaurant_id);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null,
  phone text not null,
  orders_count int not null default 0,
  total_spent bigint not null default 0,
  last_order_at timestamptz,
  unique (restaurant_id, phone),
  unique (restaurant_id, id)
);
create table public.delivery_addresses (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null,
  customer_id uuid not null,
  address text not null,
  last_used_at timestamptz not null default now(),
  unique (customer_id, address),
  foreign key (restaurant_id, customer_id) references public.customers (restaurant_id, id) on delete cascade
);
create index delivery_addresses_customer_idx on public.delivery_addresses (restaurant_id, customer_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number int not null,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  type text not null check (type in ('dine_in', 'delivery')),
  table_id uuid,
  customer_name text not null default 'Mehmon' check (length(customer_name) <= 60),
  customer_phone text,
  delivery_address text,
  delivery_instructions text,
  notes text,
  status text not null default 'new' check (status in ('new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled')),
  subtotal bigint not null check (subtotal >= 0),
  discount bigint not null default 0 check (discount between 0 and subtotal),
  promotion_id uuid references public.promotions (id) on delete set null,
  delivery_fee bigint not null default 0 check (delivery_fee >= 0),
  total bigint not null,
  cancel_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  tracking_hash text, -- SHA-256 of the guest's tracking token
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total = subtotal - discount + delivery_fee),
  check (type = 'dine_in' or delivery_address is not null),
  unique (restaurant_id, number),
  unique (restaurant_id, id),
  foreign key (restaurant_id, table_id) references public.tables (restaurant_id, id) on delete set null (table_id)
);
create index orders_created_idx on public.orders (restaurant_id, created_at desc);
create index orders_status_idx on public.orders (restaurant_id, status);
create index orders_table_idx on public.orders (table_id) where table_id is not null;
create index orders_phone_idx on public.orders (restaurant_id, customer_phone);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  restaurant_id uuid not null,
  product_id uuid references public.products (id) on delete set null,
  name_snapshot text not null,
  unit_price bigint not null check (unit_price >= 0),
  quantity int not null check (quantity between 1 and 50),
  notes text,
  foreign key (restaurant_id, order_id) references public.orders (restaurant_id, id) on delete cascade
);
create index order_items_order_idx on public.order_items (restaurant_id, order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null,
  restaurant_id uuid not null,
  status text not null,
  at timestamptz not null default now(),
  by uuid,
  foreign key (restaurant_id, order_id) references public.orders (restaurant_id, id) on delete cascade
);
create index order_history_idx on public.order_status_history (restaurant_id, order_id);

-- Only cash on site is real today. A payment provider plugs in later by adding methods and a provider reference.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null,
  order_id uuid not null unique,
  method text not null default 'cash' check (method in ('cash')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  amount bigint not null check (amount >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (restaurant_id, order_id) references public.orders (restaurant_id, id) on delete cascade
);
create index payments_restaurant_idx on public.payments (restaurant_id, order_id);

create table private.rate_hits (key text not null, at timestamptz not null default now());
create index rate_hits_idx on private.rate_hits (key, at);
