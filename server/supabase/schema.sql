-- Underworld · Supabase schema (temporary managed Postgres)
-- Run once in Supabase SQL Editor. All application writes go through the
-- Underworld API with the service-role key; browser clients never write here.
-- The current SQLite server remains the source of truth until the adapter in
-- docs/SUPABASE_VERCEL.md is implemented and tested.

create extension if not exists pgcrypto;
create extension if not exists citext;

-- Supabase Auth owns e-mail/password/OAuth. This table extends auth.users.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email citext not null,
  name text not null default '',
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_expires_at timestamptz,
  telemetry_opt_in boolean not null default false,
  telemetry_updated_at timestamptz,
  trial_started_at timestamptz,
  terms_version text not null default '1.0',
  consent_version text not null default '2026-12',
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Mirror new Supabase Auth users into public.profiles. Plan fields stay
-- server-controlled: the trigger writes only identity fields.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'pro' check (plan in ('pro')),
  status text not null default 'active' check (status in ('active', 'expired', 'cancelled', 'past_due')),
  source text not null default 'paid' check (source in ('paid', 'trial', 'manual', 'promo')),
  seats integer not null default 1 check (seats between 1 and 64),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  renews_automatically boolean not null default false,
  provider text,
  provider_ref text,
  created_at timestamptz not null default now()
);
create index if not exists idx_subscriptions_profile on public.subscriptions(profile_id, expires_at desc);

create table if not exists public.products (
  id text primary key,
  name text not null,
  term_days integer not null check (term_days > 0),
  max_activations integer not null check (max_activations between 1 and 64),
  price_rub integer not null check (price_rub >= 0),
  features jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.license_keys (
  id text primary key,
  key_hash text not null unique,
  prefix text not null default '',
  last4 text not null default '',
  product_id text references public.products(id) on delete set null,
  account_id uuid references public.profiles(id) on delete set null,
  order_id text unique,
  term_days integer not null default 30,
  max_activations integer not null default 1,
  features jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_reason text
);
create index if not exists idx_license_keys_account on public.license_keys(account_id);
create index if not exists idx_license_keys_expiry on public.license_keys(expires_at);

create table if not exists public.license_activations (
  id bigint generated always as identity primary key,
  key_id text not null references public.license_keys(id) on delete cascade,
  device_hash text not null,
  device_label text not null default 'Устройство',
  activated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  deactivated_at timestamptz,
  blocked_at timestamptz,
  blocked_reason text,
  unique (key_id, device_hash)
);
create index if not exists idx_activations_key on public.license_activations(key_id);

create table if not exists public.license_events (
  id bigint generated always as identity primary key,
  key_id text not null references public.license_keys(id) on delete cascade,
  type text not null,
  device_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  account_id uuid references public.profiles(id) on delete set null,
  product_id text references public.products(id) on delete set null,
  amount_rub integer not null default 0,
  status text not null default 'created' check (status in ('created', 'paid', 'fulfilled', 'cancelled', 'refunded')),
  contact text,
  telegram text,
  comment text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  fulfilled_at timestamptz,
  issued_key_id text references public.license_keys(id) on delete set null
);
create index if not exists idx_orders_account on public.orders(account_id, created_at desc);

create table if not exists public.telemetry_events (
  id bigint generated always as identity primary key,
  install_id text not null,
  event text not null,
  app_version text not null,
  os text not null,
  arch text not null,
  locale text not null,
  props jsonb not null default '{}'::jsonb,
  consent_version text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_telemetry_created on public.telemetry_events(created_at);
create index if not exists idx_telemetry_install on public.telemetry_events(install_id);

create table if not exists public.email_codes (
  id uuid primary key default gen_random_uuid(),
  email citext not null,
  code_hash text not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);
create index if not exists idx_email_codes_lookup on public.email_codes(email, created_at desc);

create table if not exists public.device_authorizations (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null,
  user_code text not null unique,
  device_label text not null default 'Android',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  approved_account_id uuid references public.profiles(id) on delete cascade,
  approved_at timestamptz,
  denied_at timestamptz,
  consumed_at timestamptz
);
create index if not exists idx_device_auth_expiry on public.device_authorizations(expires_at);

create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  target text,
  detail jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);

-- Product matrix: term × devices. Keep in sync with server/src/server.mjs.
insert into public.products (id, name, term_days, max_activations, price_rub, features, active)
select v.id, v.name, v.term_days, v.max_activations, v.price_rub,
       to_jsonb(f.features), true
from (values
  ('pro-30-1','Pro · 30 дней · 1 устройство',30,1,299),
  ('pro-30-2','Pro · 30 дней · 2 устройства',30,2,399),
  ('pro-30-3','Pro · 30 дней · 3 устройства',30,3,499),
  ('pro-30-4','Pro · 30 дней · 4 устройства',30,4,599),
  ('pro-30-5','Pro · 30 дней · 5 устройств',30,5,699),
  ('pro-90-1','Pro · 90 дней · 1 устройство',90,1,749),
  ('pro-90-2','Pro · 90 дней · 2 устройства',90,2,949),
  ('pro-90-3','Pro · 90 дней · 3 устройства',90,3,1149),
  ('pro-90-4','Pro · 90 дней · 4 устройства',90,4,1349),
  ('pro-90-5','Pro · 90 дней · 5 устройств',90,5,1549),
  ('pro-365-1','Pro · 365 дней · 1 устройство',365,1,2490),
  ('pro-365-2','Pro · 365 дней · 2 устройства',365,2,2790),
  ('pro-365-3','Pro · 365 дней · 3 устройства',365,3,3090),
  ('pro-365-4','Pro · 365 дней · 4 устройства',365,4,3390),
  ('pro-365-5','Pro · 365 дней · 5 устройств',365,5,3690),
  ('pro-3650-1','Pro · 10 лет · 1 устройство',3650,1,5990),
  ('pro-3650-2','Pro · 10 лет · 2 устройства',3650,2,6490),
  ('pro-3650-3','Pro · 10 лет · 3 устройства',3650,3,6990),
  ('pro-3650-4','Pro · 10 лет · 4 устройства',3650,4,7490),
  ('pro-3650-5','Pro · 10 лет · 5 устройств',3650,5,7990)
) as v(id, name, term_days, max_activations, price_rub)
cross join (select array[
  'core','warp','zapret','telegram-ws','diagnostics-basic','games-catalog',
  'warp-auto','diagnostics-export','profiles-sync','diagnostics-history',
  'games-route','games-ping','multi-device','priority-support','early-access'
]::text[] as features) as f
on conflict (id) do update set
  name = excluded.name,
  term_days = excluded.term_days,
  max_activations = excluded.max_activations,
  price_rub = excluded.price_rub,
  features = excluded.features,
  active = true;

-- RLS: clients may read only their own profile. Everything else is service-role
-- only; views and policies for licenses/orders can be added after the API
-- adapter is in place, so a compromised browser session cannot read key hashes.
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.products enable row level security;
alter table public.license_keys enable row level security;
alter table public.license_activations enable row level security;
alter table public.license_events enable row level security;
alter table public.orders enable row level security;
alter table public.telemetry_events enable row level security;
alter table public.email_codes enable row level security;
alter table public.device_authorizations enable row level security;
alter table public.admin_audit enable row level security;

drop policy if exists profiles_self_select on public.profiles;
create policy profiles_self_select on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select to anon, authenticated using (active = true);

-- Only the service role (API) may mutate profile, keys, orders, telemetry.
revoke insert, update, delete on all tables in schema public from anon, authenticated;

comment on table public.profiles is 'Underworld account projection. Auth credentials live in auth.users.';
comment on table public.license_keys is 'Only HMAC hashes and last four characters; plaintext keys are never stored.';
comment on table public.telemetry_events is 'Anonymous technical events, only after explicit opt-in.';
