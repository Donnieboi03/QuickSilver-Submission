-- On-chain top-up records. One row per submitted tx; tx_hash is unique to prevent double credit.
create table public.wallet_topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  tx_hash text not null,
  chain_id integer not null,
  amount_usdc numeric not null check (amount_usdc > 0),
  from_address text not null,
  to_address text not null,
  status text not null default 'pending', -- pending | confirmed | failed
  error text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (chain_id, tx_hash)
);

create index wallet_topups_user_idx on public.wallet_topups (user_id, created_at desc);

alter table public.wallet_topups enable row level security;

create policy "topups_select_self"
  on public.wallet_topups for select
  using (auth.uid() = user_id);

create policy "topups_insert_self"
  on public.wallet_topups for insert
  with check (auth.uid() = user_id);

-- Updates only via edge function (service role). No user-facing update/delete policy.