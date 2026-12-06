-- Basically myLife : table unique de synchronisation.
-- Générique : un module qui ajoute une table locale n'a besoin d'AUCUNE migration ici.
-- À exécuter une fois dans Supabase > SQL Editor.

create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  table_name text    not null,
  id         uuid    not null,
  updated_at bigint  not null,
  deleted    smallint not null default 0,
  data       jsonb   not null,
  primary key (user_id, table_name, id)
);

create index if not exists records_user_updated on public.records (user_id, updated_at);

alter table public.records enable row level security;

drop policy if exists "own records" on public.records;
create policy "own records" on public.records
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
