create table if not exists relayer_requests (
  request_id uuid primary key,
  owner text not null,
  chain_id integer not null,
  token_address text not null,
  spender text not null,
  permit_nonce numeric(78, 0) not null,
  status text not null default 'received' check (status in ('received', 'submitted', 'confirmed', 'failed')),
  tx_hash text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chain_id, token_address, owner, permit_nonce)
);

create index if not exists relayer_requests_owner_created_idx
  on relayer_requests (owner, created_at desc);

create table if not exists paypal_subscriptions (
  subscription_id text primary key,
  plan_id text not null,
  wallet_address text not null,
  status text not null default 'pending' check (status in ('pending', 'activated', 'fulfilled', 'failed')),
  last_event_id text,
  tx_hash text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists paypal_subscriptions_wallet_idx
  on paypal_subscriptions (wallet_address, created_at desc);

create table if not exists paypal_webhook_events (
  event_id text primary key,
  subscription_id text not null,
  event_type text not null,
  created_at timestamptz not null default now()
);

create table if not exists ai_automations (
  automation_id uuid primary key,
  name text not null,
  agent text not null check (agent in ('market', 'risk', 'launch')),
  cadence_seconds integer not null check (cadence_seconds between 900 and 86400),
  context text not null default '',
  enabled boolean not null default true,
  next_run_at timestamptz not null default now(),
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_automations_due_idx
  on ai_automations (enabled, next_run_at);

create table if not exists ai_automation_runs (
  run_id uuid primary key,
  automation_id uuid not null references ai_automations (automation_id) on delete cascade,
  status text not null check (status in ('running', 'completed', 'failed', 'skipped')),
  agent text not null check (agent in ('market', 'risk', 'launch')),
  input_context text not null,
  output_text text,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists ai_automation_runs_automation_started_idx
  on ai_automation_runs (automation_id, started_at desc);

create table if not exists auth_nonces (
  nonce text primary key,
  address text not null,
  message text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create index if not exists auth_nonces_address_idx
  on auth_nonces (address, expires_at desc);

create table if not exists auth_sessions (
  session_id uuid primary key,
  address text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists auth_sessions_address_idx
  on auth_sessions (address, expires_at desc);
