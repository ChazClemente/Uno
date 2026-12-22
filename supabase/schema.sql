-- Uno: i-paste ang buong file sa Supabase > SQL Editor > Run. Ligtas itong i-run ulit.

create table if not exists public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind            text not null check (kind in ('withdrawal', 'expense')),
  cents           integer not null check (cents between 1 and 999999999),
  day             date not null,
  category        text check (category in ('Food', 'Gas/Commute', 'Bills', 'Wants', 'Misc')),
  description     text not null default '' check (char_length(description) <= 100),
  bank            text not null default '' check (char_length(bank) <= 100),
  notes           text not null default '' check (char_length(notes) <= 300),
  currency        text not null default 'PHP' check (char_length(currency) = 3),
  original_amount numeric,
  exchange_rate   numeric,
  account_name    text not null default '' check (char_length(account_name) <= 60),
  paid_with       text not null default 'cash' check (paid_with in ('cash', 'card')),
  created_at      timestamptz not null default now(),
  check (kind <> 'expense' or (category is not null and description <> ''))
);

-- Para sa table na ginawa na dati: idagdag ang column kung wala pa.
alter table public.transactions add column if not exists paid_with text not null default 'cash' check (paid_with in ('cash', 'card'));

create index if not exists transactions_user_day on public.transactions (user_id, day desc, created_at desc);

create table if not exists public.preferences (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  inbox      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.transactions enable row level security;
alter table public.preferences  enable row level security;

revoke all on public.transactions, public.preferences from anon;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update on public.preferences to authenticated;

drop policy if exists "own transactions" on public.transactions;
create policy "own transactions" on public.transactions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own preferences" on public.preferences;
create policy "own preferences" on public.preferences for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
