-- Basically myLife : table unique de synchronisation.
-- Générique : un module qui ajoute une table locale n'a besoin d'AUCUNE migration ici.
-- À exécuter dans Supabase > SQL Editor (ré-exécutable sans risque).

create table if not exists public.records (
  user_id    uuid     not null default auth.uid() references auth.users(id) on delete cascade,
  table_name text     not null,
  id         text     not null,            -- texte : certains ids ne sont pas des UUID (ex. offres "source:idExterne")
  updated_at bigint   not null,            -- horloge de l'appareil qui a modifié (fusion "le plus récent gagne")
  deleted    smallint not null default 0,
  data       jsonb    not null,
  server_ts  bigint   not null default 0,  -- horloge du serveur, posée par le trigger : sert à tirer les nouveautés
  primary key (user_id, table_name, id)
);

-- Mise à niveau d'une ancienne version du schéma
alter table public.records alter column id type text;
alter table public.records add column if not exists server_ts bigint not null default 0;

drop index if exists records_user_updated;
create index if not exists records_user_server_ts on public.records (user_id, server_ts);

-- 1) Horodatage serveur : les appareils tirent "tout ce que le serveur a reçu depuis X",
--    ce qui reste juste même si l'horloge d'un PC est décalée.
-- 2) Garde-fou : une version plus ancienne n'écrase jamais une version plus récente
--    (deux appareils qui synchronisent en même temps), et un renvoi identique ne fait pas d'écho.
create or replace function public.records_before_write() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return null; -- version existante plus récente (ou identique) : on la garde
  end if;
  new.server_ts := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  return new;
end $$;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
  before insert or update on public.records
  for each row execute function public.records_before_write();

alter table public.records enable row level security;

drop policy if exists "own records" on public.records;
create policy "own records" on public.records
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Temps réel : prévient les autres appareils ouverts dès qu'une ligne change.
do $$
begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null;
end $$;
