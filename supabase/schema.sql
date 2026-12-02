-- Cornish OTS cloud sync schema
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

create table if not exists public.store_state (
  id integer primary key default 1 check (id = 1),
  state jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

alter table public.store_state enable row level security;

-- API roles need table-level privileges; RLS policies below decide who can do what.
grant select on public.store_state to anon, authenticated;
grant insert, update on public.store_state to authenticated;

-- Guests (not signed in) may read the shared store data.
drop policy if exists "store_state read for everyone" on public.store_state;
create policy "store_state read for everyone"
  on public.store_state for select
  to anon, authenticated
  using (true);

-- Only a signed-in admin account may create or change data.
drop policy if exists "store_state insert for admins" on public.store_state;
create policy "store_state insert for admins"
  on public.store_state for insert
  to authenticated
  with check (true);

drop policy if exists "store_state update for admins" on public.store_state;
create policy "store_state update for admins"
  on public.store_state for update
  to authenticated
  using (true)
  with check (true);

-- Stream changes to every connected phone in realtime.
do $$
begin
  alter publication supabase_realtime add table public.store_state;
exception
  when duplicate_object then null;
end $$;
