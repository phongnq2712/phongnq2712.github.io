-- Run in the Supabase SQL Editor AFTER notes.sql. Safe to run more than once.
-- Adds: admin role (for Notes) and per-user city lists (for Weather).

-- ---------- Admins ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
-- No policies on purpose: nobody can read or edit this table through the API.
-- Add admins here in the SQL Editor only.

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- The admin account that was hardcoded in notes.sql
insert into public.admins (user_id)
values ('913b0928-a7f9-4acb-88dc-f8f9dedac617')
on conflict do nothing;

-- Notes can only be changed by admins
drop policy if exists "only me can write" on public.notes;
drop policy if exists "admins can write" on public.notes;
create policy "admins can write" on public.notes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- Per-user weather cities ----------
create table if not exists public.user_cities (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  country text not null default '' check (char_length(country) <= 2),
  created_at timestamptz not null default now()
);

alter table public.user_cities enable row level security;

grant select, insert, update, delete on public.user_cities to authenticated;

drop policy if exists "read own cities" on public.user_cities;
create policy "read own cities" on public.user_cities
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Counting rows must happen in a security definer function. Counting inside the
-- policy itself makes Postgres report "infinite recursion detected in policy".
create or replace function public.my_city_count()
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select count(*)::int from public.user_cities where user_id = auth.uid();
$$;

revoke all on function public.my_city_count() from public;
grant execute on function public.my_city_count() to authenticated;

-- Max 20 cities per user
drop policy if exists "add own cities" on public.user_cities;
create policy "add own cities" on public.user_cities
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.my_city_count() < 20
  );

drop policy if exists "update own cities" on public.user_cities;
create policy "update own cities" on public.user_cities
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "delete own cities" on public.user_cities;
create policy "delete own cities" on public.user_cities
  for delete to authenticated
  using (user_id = (select auth.uid()));
