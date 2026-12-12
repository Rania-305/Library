-- The library's database. Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Running it again is safe: it skips what already exists and replaces the rules.
--
-- Rule: each user can read and write only their own rows. Row level security (RLS)
-- makes the database itself check this on every request, so it still holds if someone
-- skips the website and calls Supabase directly with the public key.

-- One row per user per saved book. Fields match a saved book in storage.js.
create table if not exists public.books (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  key         text not null,                 -- Open Library's id, like "/works/OL123W"
  title       text not null,
  authors     text[] not null default '{}',
  year        int,
  cover_id    bigint,
  editions    int not null default 0,
  topic       text not null default '',
  tagged      boolean not null default false,
  status      text not null check (status in ('want', 'reading', 'finished', 'quit')),
  folder      text not null default '',
  reason      text not null default '' check (char_length(reason) <= 140),
  finished_at timestamptz,
  saved_at    timestamptz not null default now(), -- the shelf shows the newest first
  primary key (user_id, key)
);

-- Folder names, so a folder can exist with no books in it.
create table if not exists public.folders (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name    text not null check (char_length(name) between 1 and 40),
  primary key (user_id, name)
);

alter table public.books enable row level security;
alter table public.folders enable row level security;

-- Logged-in users may see, add, change and delete only rows whose user_id is their own.
-- "with check" also stops them adding a row with someone else's user_id.
drop policy if exists "Own books only" on public.books;
create policy "Own books only" on public.books
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own folders only" on public.folders;
create policy "Own folders only" on public.folders
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Guests (the "anon" role) get nothing. Logged-in users get access, limited by the rules above.
revoke all on public.books, public.folders from anon;
grant select, insert, update, delete on public.books, public.folders to authenticated;
