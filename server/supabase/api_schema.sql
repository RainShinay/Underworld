-- Underworld API schema for Supabase Postgres.
-- The API uses its own auth, so these tables mirror the SQLite storage. They
-- live in a dedicated schema and are never exposed through PostgREST.
create schema if not exists underworld;

create table if not exists underworld.accounts (
  id text primary key,
  email text not null unique,
  name text not null default '',
  password_hash text not null,
  password_salt text not null,
  plan text not null default 'free',
  plan_expires_at text,
  terms_version text not null,
  consent_version text not null,
  consent_at text not null,
  created_at text not null,
  telemetry_opt_in integer not null default 0,
  telemetry_updated_at text,
  trial_started_at text
);

create table if not exists underworld.sessions (
  token_hash text primary key,
  account_id text not null references underworld.accounts(id) on delete cascade,
  created_at text not null,
  expires_at text not null,
  last_seen_at text not null,
  client_label text
);
create index if not exists uw_sessions_account on underworld.sessions(account_id);
create index if not exists uw_sessions_expiry on underworld.sessions(expires_at);

create table if not exists underworld.telemetry_events (
  id bigserial primary key,
  install_id text not null,
  event text not null,
  app_version text not null,
  os text not null,
  arch text not null,
  locale text not null,
  props text not null default '{}',
  consent_version text not null,
  created_at text not null
);
create index if not exists uw_telemetry_created on underworld.telemetry_events(created_at);
create index if not exists uw_telemetry_install on underworld.telemetry_events(install_id);
create index if not exists uw_telemetry_event on underworld.telemetry_events(event);

create table if not exists underworld.products (
  id text primary key,
  name text not null,
  term_days integer not null,
  max_activations integer not null,
  price_rub integer not null,
  features text not null default '[]',
  active integer not null default 1,
  created_at text not null
);

create table if not exists underworld.license_keys (
  id text primary key,
  key_hash text not null unique,
  prefix text not null,
  last4 text not null,
  product_id text references underworld.products(id),
  term_days integer not null,
  max_activations integer not null,
  features text not null default '[]',
  email text,
  note text,
  status text not null default 'active',
  issued_at text not null,
  expires_at text not null,
  revoked_at text,
  revoked_reason text,
  created_by text not null,
  order_id text,
  account_id text references underworld.accounts(id) on delete set null
);
create index if not exists uw_keys_issued on underworld.license_keys(issued_at);
create index if not exists uw_keys_email on underworld.license_keys(email);
create index if not exists uw_keys_account on underworld.license_keys(account_id);
create unique index if not exists uw_keys_order_unique on underworld.license_keys(order_id) where order_id is not null;

create table if not exists underworld.license_activations (
  id bigserial primary key,
  key_id text not null references underworld.license_keys(id) on delete cascade,
  device_hash text not null,
  device_label text,
  activated_at text not null,
  last_seen_at text not null,
  deactivated_at text,
  blocked_at text,
  blocked_reason text,
  unique(key_id, device_hash)
);
create index if not exists uw_activations_key on underworld.license_activations(key_id);

create table if not exists underworld.license_events (
  id bigserial primary key,
  key_id text references underworld.license_keys(id) on delete cascade,
  action text not null,
  actor text not null,
  detail text,
  created_at text not null
);
create index if not exists uw_license_events_key on underworld.license_events(key_id);

create table if not exists underworld.admin_audit (
  id bigserial primary key,
  actor text not null,
  action text not null,
  target text,
  detail text,
  ip_hash text,
  created_at text not null
);
create index if not exists uw_audit_created on underworld.admin_audit(created_at);

create table if not exists underworld.rate_limits (
  bucket text not null,
  window_start bigint not null,
  count integer not null,
  primary key (bucket, window_start)
);
create index if not exists uw_rate_limits_window on underworld.rate_limits(window_start);

create table if not exists underworld.orders (
  id text primary key,
  product_id text references underworld.products(id),
  telegram text,
  email text,
  amount_rub integer not null,
  status text not null,
  note text,
  admin_note text,
  license_key_id text references underworld.license_keys(id) on delete set null,
  created_at text not null,
  updated_at text not null,
  paid_at text,
  issued_at text
);
create index if not exists uw_orders_created on underworld.orders(created_at);
create index if not exists uw_orders_status on underworld.orders(status);
create index if not exists uw_orders_telegram on underworld.orders(telegram);

create table if not exists underworld.email_codes (
  id text primary key,
  email text not null,
  code_hash text not null,
  attempts integer not null default 0,
  created_at text not null,
  expires_at text not null,
  consumed_at text
);
create index if not exists uw_email_codes_email on underworld.email_codes(email, created_at);

create table if not exists underworld.device_authorizations (
  id text primary key,
  device_code_hash text not null unique,
  user_code text not null unique,
  device_id text,
  device_label text,
  status text not null default 'pending',
  account_id text references underworld.accounts(id) on delete cascade,
  created_at text not null,
  expires_at text not null,
  approved_at text,
  consumed_at text
);
create index if not exists uw_device_auth_expiry on underworld.device_authorizations(expires_at);

create table if not exists underworld.diagnostics_runs (
  account_id text not null references underworld.accounts(id) on delete cascade,
  id text not null,
  app_version text not null,
  created_at text not null,
  took_ms integer,
  total integer not null,
  ok_count integer not null,
  warn_count integer not null,
  fail_count integer not null,
  issues text not null default '[]',
  received_at text not null,
  primary key(account_id, id)
);
create index if not exists uw_diagnostics_runs_account on underworld.diagnostics_runs(account_id, created_at);

create table if not exists underworld.profile_backups (
  account_id text not null references underworld.accounts(id) on delete cascade,
  id text not null,
  app_version text not null,
  created_at text not null,
  bytes integer not null,
  envelope text not null,
  received_at text not null,
  primary key(account_id, id)
);
create index if not exists uw_profile_backups_account on underworld.profile_backups(account_id, created_at);

-- API role only. The schema is not listed in Supabase PostgREST.
revoke all on schema underworld from anon, authenticated;
revoke all on all tables in schema underworld from anon, authenticated;
