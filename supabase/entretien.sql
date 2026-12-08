-- Basically myLife : entretien quotidien côté serveur (après schema.sql). Ré-exécutable sans risque.
-- Chaque nuit (pg_cron, 3 h 17 UTC) :
--   1) purge : le contenu des éléments supprimés depuis plus de 30 jours est vidé, comme sur les appareils
--      (même pour un compte dont aucun appareil ne s'ouvre) ; la marque de suppression reste pour la synchro ;
--   2) sauvegarde : une copie complète par compte, au format d'export de l'appli, les 7 derniers jours gardés.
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

create or replace function public.entretien_quotidien() returns void
language plpgsql security definer set search_path = public as $$
declare
  maintenant bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  trente_jours constant bigint := 30::bigint * 86400000;
begin
  -- 1) purge (même règle que pierreTombale dans src/core/corbeille.ts) ; le trigger pose server_ts : les appareils la reçoivent.
  --    Date de la version vidée : après celle de la ligne, même si l'horloge de l'appareil qui l'a écrite avance
  --    (sinon le trigger, qui refuse une version plus ancienne, ignorerait la purge).
  update public.records r set
    data = jsonb_build_object('id', r.id, 'updatedAt', greatest(maintenant, r.updated_at + 1), 'deletedAt', s.supprime_le, 'deleted', 1, 'purged', 1),
    updated_at = greatest(maintenant, r.updated_at + 1)
  from (
    select user_id, table_name, id,
      case when jsonb_typeof(data -> 'deletedAt') = 'number' then (data ->> 'deletedAt')::numeric::bigint else updated_at end as supprime_le
    from public.records
    where deleted = 1 and coalesce(data ->> 'purged', '') <> '1'
  ) s
  where r.user_id = s.user_id and r.table_name = s.table_name and r.id = s.id
    and s.supprime_le < maintenant - trente_jours;

  -- 2) sauvegarde du jour (remplacée si l'entretien repasse le même jour)
  insert into public.sauvegardes_serveur (user_id, jour, donnees, lignes, taille)
  select user_id, current_date, d, n, octet_length(d::text)
  from (
    select user_id,
      jsonb_build_object('app', 'basically-mylife', 'exportedAt', maintenant, 'tables', jsonb_object_agg(table_name, lignes)) as d,
      sum(nb)::integer as n
    from (select user_id, table_name, jsonb_agg(data order by id) as lignes, count(*) as nb from public.records group by user_id, table_name) t
    group by user_id
  ) x
  on conflict (user_id, jour) do update set donnees = excluded.donnees, lignes = excluded.lignes, taille = excluded.taille;

  -- 7 jours gardés
  delete from public.sauvegardes_serveur where jour <= current_date - 7;
end $$;

-- réservé au serveur (pg_cron) : ni visiteur ni compte ne peut l'appeler par l'API
revoke execute on function public.entretien_quotidien() from public, anon, authenticated;

-- Planification (Supabase a pg_cron ; ignorée ailleurs). Même nom : ré-exécuter met à jour la tâche au lieu d'en ajouter une.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('bml-entretien-quotidien', '17 3 * * *', 'select public.entretien_quotidien()');
  end if;
end $$;
-- Vérifier : select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'bml-entretien-quotidien') order by start_time desc limit 5;
-- Lancer à la main : select public.entretien_quotidien();
