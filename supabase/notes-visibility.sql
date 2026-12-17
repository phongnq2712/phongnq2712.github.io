-- Run in the Supabase SQL Editor. Safe to run more than once.
-- Lets admins hide a note from visitors (enabled = false) without deleting it.

alter table public.notes
  add column if not exists enabled boolean not null default true;

-- Visitors and members can only read enabled notes.
-- Admins still see everything through the "admins can write" policy (accounts.sql).
drop policy if exists "anyone can read" on public.notes;
drop policy if exists "anyone can read enabled notes" on public.notes;
create policy "anyone can read enabled notes" on public.notes
  for select using (enabled);

-- Removes the PHP tab: that tab only existed because of this one placeholder note
-- (three generic bullet points). Notes you wrote yourself in a PHP category are not touched.
delete from public.notes
where category = 'PHP' and title = 'PHP basics';
