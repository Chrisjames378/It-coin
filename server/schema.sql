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
