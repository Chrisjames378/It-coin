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
