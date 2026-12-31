-- Run in the Supabase SQL Editor. Safe to run more than once.
-- Adds: each member's private list of gold purchases (the My gold page).
-- Weights are in chỉ (3.75 g), prices in VND per chỉ. Both prices are typed in by the member.

create table if not exists public.gold_purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bought_on date not null,
  shop text not null check (char_length(btrim(shop)) between 1 and 80),
  quantity numeric(8, 2) not null check (quantity > 0),
  buy_price numeric(15, 4) not null check (buy_price between 1 and 1000000000),
  sell_price numeric(15, 4) not null check (sell_price between 1 and 1000000000),
  created_at timestamptz not null default now()
);

-- The first version had whole numbers. Decimals are needed because the page divides the amount
-- paid by the weight: 100.000.000 for 7 chỉ must still add up to 100.000.000.
alter table public.gold_purchases
  alter column buy_price type numeric(15, 4),
  alter column sell_price type numeric(15, 4);

create index if not exists gold_purchases_user_id_idx on public.gold_purchases (user_id);

alter table public.gold_purchases enable row level security;

revoke all on public.gold_purchases from anon;
grant select, insert, update, delete on public.gold_purchases to authenticated;

drop policy if exists "read own gold" on public.gold_purchases;
create policy "read own gold" on public.gold_purchases
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Counted in a security definer function for the same reason as my_city_count (accounts.sql)
create or replace function public.my_gold_count()
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select count(*)::int from public.gold_purchases where user_id = auth.uid();
$$;

revoke all on function public.my_gold_count() from public;
grant execute on function public.my_gold_count() to authenticated;

-- Max 500 purchases per user
drop policy if exists "add own gold" on public.gold_purchases;
create policy "add own gold" on public.gold_purchases
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.my_gold_count() < 500
  );

drop policy if exists "update own gold" on public.gold_purchases;
create policy "update own gold" on public.gold_purchases
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "delete own gold" on public.gold_purchases;
create policy "delete own gold" on public.gold_purchases
  for delete to authenticated
  using (user_id = (select auth.uid()));
