create table if not exists public.store_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('preorder', 'stock', 'deck', 'single')),
  name text not null,
  subtype text,
  price numeric,
  qty integer not null default 0,
  release_date date,
  spots_total integer,
  set_code text,
  rarity text,
  item_condition text,
  is_new boolean not null default false,
  is_staple boolean not null default false,
  note text,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.store_items enable row level security;

create policy "Anyone can select active store items"
  on public.store_items
  for select
  to anon, authenticated
  using (is_active = true);

create policy "Admin can select all store items"
  on public.store_items
  for select
  to authenticated
  using (true);

create policy "Admin can insert store items"
  on public.store_items
  for insert
  to authenticated
  with check (true);

create policy "Admin can update store items"
  on public.store_items
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Admin can delete store items"
  on public.store_items
  for delete
  to authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant select on public.store_items to anon;
grant select, insert, update, delete on public.store_items to authenticated;
grant all on public.store_items to service_role;

insert into storage.buckets (id, name, public)
values ('store-items', 'store-items', true)
on conflict (id) do nothing;

create policy "Public read store-items"
  on storage.objects
  for select
  to public
  using (bucket_id = 'store-items');

create policy "Admin write store-items"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'store-items');

create policy "Admin update store-items"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'store-items');

create policy "Admin delete store-items"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'store-items');
