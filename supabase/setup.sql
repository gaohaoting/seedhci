-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- The headset can add messages, the website can read the visible ones, and nobody with the public key can
-- change or delete anything. To take a message off the website: Table Editor > seed_messages > hidden = true.

create table public.seed_messages (
  id         uuid primary key,      -- made by the headset, so sending a message twice can't store it twice
  words      text not null check (char_length(btrim(words)) between 1 and 2000),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index seed_messages_newest on public.seed_messages (created_at desc);

alter table public.seed_messages enable row level security;

revoke all on public.seed_messages from anon, authenticated;
grant select (id, words, created_at) on public.seed_messages to anon;
grant insert (id, words) on public.seed_messages to anon;

create policy "Everyone can read visible messages" on public.seed_messages
  for select to anon using (not hidden);
create policy "Everyone can add a message" on public.seed_messages
  for insert to anon with check (true);
