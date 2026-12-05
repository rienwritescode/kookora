create table public.records (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection text not null,
  id         text not null,
  data       jsonb,
  deleted    boolean not null default false,
  primary key (user_id, collection, id)
);
alter table public.records enable row level security;
create policy "own records only" on public.records
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.records to authenticated;
