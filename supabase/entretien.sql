-- Basically myLife : entretien quotidien côté serveur (après schema.sql). Ré-exécutable sans risque.
-- Chaque nuit (pg_cron, UTC) :
--   3 h 17, purge : le contenu des éléments supprimés depuis plus de 30 jours est vidé, comme sur les appareils
--      (même pour un compte dont aucun appareil ne s'ouvre) ; la marque de suppression reste pour la synchro ;
--   3 h 27, sauvegarde : une copie des éléments de chaque compte (pas les supprimés), au format d'export de l'appli,
--      les 7 derniers jours gardés.
-- Chacun ne lit que ses sauvegardes ; personne ne peut en écrire ni lancer l'entretien depuis l'appli.

create table if not exists public.sauvegardes_serveur (
  user_id uuid    not null references auth.users(id) on delete cascade,
  jour    date    not null,
  donnees jsonb   not null,      -- { app, exportedAt, tables: { nom: [lignes] } } : importable tel quel dans l'appli
  lignes  integer not null,
  taille  integer not null,      -- octets du JSON
  primary key (user_id, jour)
);

alter table public.sauvegardes_serveur enable row level security;
drop policy if exists "sauvegardes : les siennes" on public.sauvegardes_serveur;
create policy "sauvegardes : les siennes" on public.sauvegardes_serveur for select using (auth.uid() = user_id);
-- lecture seule pour les comptes : aucune politique d'écriture, et pas de droits non plus
revoke insert, update, delete on public.sauvegardes_serveur from anon, authenticated;

-- Ancienne fonction unique (première version de ce fichier) : remplacée par les deux ci-dessous.
drop function if exists public.entretien_quotidien();

-- 1) Purge (même règle que pierreTombale dans src/core/corbeille.ts). Tâche à part, validée avant la sauvegarde :
--    les lignes vidées sont visibles tout de suite avec leur server_ts, les appareils ne les manquent pas.
create or replace function public.entretien_purge() returns integer
language plpgsql security definer set search_path = public as $$
declare
  maintenant bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  trente_jours constant bigint := 30::bigint * 86400000;
  n integer;
begin
  -- Date de la version vidée : après celle de la ligne, même si l'horloge de l'appareil qui l'a écrite avance
  -- (sinon le trigger, qui refuse une version plus ancienne, ignorerait la purge).
  update public.records r set
    data = jsonb_build_object('id', r.id, 'updatedAt', greatest(maintenant, r.updated_at + 1), 'deletedAt', s.supprime_le, 'deleted', 1, 'purged', 1),
    updated_at = greatest(maintenant, r.updated_at + 1)
  from (
    select user_id, table_name, id,
      -- deletedAt illisible ou hors limites (donnée abîmée) : on prend updated_at, sans faire échouer la purge de tous
      case when jsonb_typeof(data -> 'deletedAt') = 'number' and (data ->> 'deletedAt')::numeric between 0 and 9e15
        then (data ->> 'deletedAt')::numeric::bigint else updated_at end as supprime_le
    from public.records
    where deleted = 1 and coalesce(data ->> 'purged', '') <> '1'
  ) s
  where r.user_id = s.user_id and r.table_name = s.table_name and r.id = s.id
    and s.supprime_le < maintenant - trente_jours;
  get diagnostics n = row_count;
  return n;
end $$;

-- 2) Sauvegarde du jour, compte par compte : un compte qui échoue (donnée hors normes) est signalé
--    dans le journal de pg_cron sans priver les autres de leur sauvegarde.
--    Les éléments supprimés n'y sont pas : une corbeille vidée ne reste pas 7 jours dans les copies.
create or replace function public.entretien_sauvegarde() returns integer
language plpgsql security definer set search_path = public as $$
declare
  maintenant bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  compte uuid;
  ok integer := 0;
begin
  for compte in select distinct user_id from public.records where deleted = 0 loop
    begin
      insert into public.sauvegardes_serveur (user_id, jour, donnees, lignes, taille)
      select compte, current_date, d, n, octet_length(d::text)
      from (
        select jsonb_build_object('app', 'basically-mylife', 'exportedAt', maintenant, 'tables', jsonb_object_agg(table_name, lignes)) as d,
          sum(nb)::integer as n
        from (select table_name, jsonb_agg(data order by id) as lignes, count(*) as nb
              from public.records where user_id = compte and deleted = 0 group by table_name) t
      ) x
      on conflict (user_id, jour) do update set donnees = excluded.donnees, lignes = excluded.lignes, taille = excluded.taille;
      ok := ok + 1;
    exception when others then
      raise warning 'sauvegarde du compte % impossible : %', compte, sqlerrm;
    end;
  end loop;
  delete from public.sauvegardes_serveur where jour <= current_date - 7; -- 7 jours gardés
  return ok;
end $$;

-- réservées au serveur (pg_cron) : ni visiteur ni compte ne peut les appeler par l'API
revoke execute on function public.entretien_purge() from public, anon, authenticated;
revoke execute on function public.entretien_sauvegarde() from public, anon, authenticated;

-- Planification (Supabase a pg_cron ; ignorée ailleurs). Même nom : ré-exécuter met à jour la tâche au lieu d'en ajouter une.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if exists (select 1 from cron.job where jobname = 'bml-entretien-quotidien') then
      perform cron.unschedule('bml-entretien-quotidien'); -- première version : une seule tâche
    end if;
    perform cron.schedule('bml-purge', '17 3 * * *', 'select public.entretien_purge()');
    perform cron.schedule('bml-sauvegarde', '27 3 * * *', 'select public.entretien_sauvegarde()');
  end if;
end $$;
-- Vérifier : select jobname, schedule from cron.job;
--   historique : select * from cron.job_run_details order by start_time desc limit 10;
-- Lancer à la main : select public.entretien_purge(); select public.entretien_sauvegarde();
-- Place prise par les sauvegardes (7 copies des données vivantes ; plan gratuit : 500 Mo pour toute la base) :
--   select pg_size_pretty(pg_total_relation_size('public.sauvegardes_serveur')), pg_size_pretty(pg_database_size(current_database()));
