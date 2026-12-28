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


-- Durable Base Sepolia Transfer event index. Event identity is chain + token + tx + log index.
create table if not exists chain_indexer_state (
  chain_id integer not null,
  token_address text not null,
  last_scanned_block bigint not null,
  index_start_block bigint not null default 0,
  last_scanned_hash text,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (chain_id, token_address)
);

create table if not exists chain_transfer_events (
  chain_id integer not null,
  token_address text not null,
  transaction_hash text not null,
  log_index integer not null,
  block_number bigint not null,
  block_hash text not null,
  from_address text not null,
  to_address text not null,
  amount_base_units numeric(78, 0) not null,
  finalized boolean not null default false,
  indexed_at timestamptz not null default now(),
  primary key (chain_id, token_address, transaction_hash, log_index)
);

create index if not exists chain_transfer_events_from_block_idx
  on chain_transfer_events (chain_id, token_address, from_address, block_number desc);

create index if not exists chain_transfer_events_to_block_idx
  on chain_transfer_events (chain_id, token_address, to_address, block_number desc);


-- Outbound Revolt bot notifications. Message bodies and bot tokens are never persisted.
create table if not exists revolt_notification_events (
  event_id text primary key,
  event_type text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  provider_message_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists revolt_notification_events_created_idx
  on revolt_notification_events (created_at desc);


alter table chain_indexer_state add column if not exists index_start_block bigint not null default 0;


-- Stoat wallet ownership challenges. Only nonce hashes are persisted.
create table if not exists stoat_wallet_link_challenges (
  nonce_hash text primary key check (nonce_hash ~ '^[a-f0-9]{64}$'),
  stoat_user_id text not null,
  wallet_address text not null,
  domain text not null,
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > issued_at),
  check (expires_at <= issued_at + interval '10 minutes')
);

create index if not exists stoat_wallet_link_challenges_expiry_idx
  on stoat_wallet_link_challenges (expires_at);

create table if not exists stoat_wallet_links (
  stoat_user_id text primary key,
  wallet_address text not null unique,
  chain_id integer not null check (chain_id = 84532),
  linked_at timestamptz not null default now()
);


-- Durable per-user command throttling shared by all Stoat gateway worker instances.
create table if not exists stoat_command_rate_limits (
  stoat_user_id text not null,
  command_kind text not null check (command_kind in ('help', 'holder', 'link')),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 1),
  updated_at timestamptz not null default now(),
  primary key (stoat_user_id, command_kind)
);
