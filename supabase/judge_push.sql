create table if not exists public.admin_push_tokens (
  token text primary key,
  user_id uuid not null default auth.uid(),
  updated_at timestamptz not null default now()
);

alter table public.admin_push_tokens enable row level security;

create policy "Authenticated users can select own push tokens"
  on public.admin_push_tokens
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "Authenticated users can insert own push tokens"
  on public.admin_push_tokens
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "Authenticated users can update own push tokens"
  on public.admin_push_tokens
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Authenticated users can delete own push tokens"
  on public.admin_push_tokens
  for delete
  to authenticated
  using (user_id = auth.uid());
