-- Run in the Supabase SQL Editor. Safe to run more than once.
-- Adds tags to notes (used by the tag chips, tag filter and search).

alter table public.notes
  add column if not exists tags text[] not null default '{}';

-- Starter tags for the notes created by notes.sql (only where none are set yet)
update public.notes set tags = '{java,oop,design}'     where tags = '{}' and title like 'SOLID%';
update public.notes set tags = '{java,jvm,memory}'     where tags = '{}' and title like 'Garbage Collector%';
update public.notes set tags = '{php,basics}'          where tags = '{}' and title = 'PHP basics';
update public.notes set tags = '{leetcode,hashmap,sorting}' where tags = '{}' and title like 'Group Anagrams%';
