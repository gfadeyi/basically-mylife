-- Social : amis (par code ami, avec acceptation) et partage des totaux de la semaine.
-- À exécuter APRÈS comptes.sql (SQL Editor de Supabase). Ré-exécutable sans risque.
-- Rien n'est visible d'un autre compte tant que deux personnes ne sont pas amies ; on ne partage que des totaux
-- de la semaine (jamais le détail des données), et seulement si on l'a activé dans l'appli.

-- ---------------------------------------------------------------- code ami
-- 10 caractères hexadécimaux (40 bits) : se donne à un ami, ne permet que d'envoyer une demande.
alter table public.profiles add column if not exists code_ami text
  not null default upper(substr(md5(gen_random_uuid()::text), 1, 10)) unique;

-- ---------------------------------------------------------------- amis
create table if not exists public.amis (
  de         uuid not null references auth.users(id) on delete cascade, -- qui a demandé
  vers       uuid not null references auth.users(id) on delete cascade,
  accepte    boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (de, vers),
  check (de <> vers)
);
alter table public.amis enable row level security;

drop policy if exists "amis : les deux" on public.amis;
create policy "amis : les deux" on public.amis for select using (auth.uid() in (de, vers));
drop policy if exists "amis : accepter" on public.amis;
create policy "amis : accepter" on public.amis for update using (vers = auth.uid()) with check (vers = auth.uid() and accepte);
drop policy if exists "amis : retirer" on public.amis;
create policy "amis : retirer" on public.amis for delete using (auth.uid() in (de, vers));
-- on ne crée une demande que par demander_ami() (avec le code ami) : pas d'insertion directe
-- une seule ligne par paire, quel que soit le sens (deux demandes croisées simultanées)
create unique index if not exists amis_paire on public.amis (least(de, vers), greatest(de, vers));
revoke insert, update on public.amis from anon, authenticated;
grant select, delete on public.amis to authenticated;
grant update (accepte) on public.amis to authenticated;

create or replace function public.sont_amis(p_autre uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.amis where accepte
    and ((de = auth.uid() and vers = p_autre) or (de = p_autre and vers = auth.uid())));
$$;

-- Le nom visible d'une personne avec qui on a une demande (envoyée, reçue ou acceptée) devient lisible.
drop policy if exists "profil : amis" on public.profiles;
create policy "profil : amis" on public.profiles for select using (
  exists (select 1 from public.amis where (de = auth.uid() and vers = user_id) or (de = user_id and vers = auth.uid())));

-- Envoie une demande au titulaire de ce code. Si lui nous avait déjà demandé : c'est accepté des deux côtés.
-- Réponses : 'envoye', 'accepte', 'deja', 'introuvable' (code inconnu ou le sien : même réponse, rien à deviner).
create or replace function public.demander_ami(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare cible uuid; moi uuid := auth.uid();
begin
  if moi is null then return 'introuvable'; end if;
  select user_id into cible from public.profiles where code_ami = upper(trim(p_code));
  if cible is null or cible = moi then return 'introuvable'; end if;
  if exists (select 1 from public.amis where (de = moi and vers = cible) or (de = cible and vers = moi and accepte)) then return 'deja'; end if;
  update public.amis set accepte = true where de = cible and vers = moi;
  if found then return 'accepte'; end if;
  insert into public.amis (de, vers) values (moi, cible);
  return 'envoye';
exception when unique_violation then return 'deja'; -- demande croisée arrivée au même moment
end $$;
revoke execute on function public.demander_ami(text) from public, anon;
grant execute on function public.demander_ami(text) to authenticated;
revoke execute on function public.sont_amis(uuid) from public, anon;
grant execute on function public.sont_amis(uuid) to authenticated;

-- ---------------------------------------------------------------- partage des totaux de la semaine
create or replace function public.stats_valides(s jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(s) = 'object' and (select count(*) <= 12 and coalesce(bool_and(k ~ '^[a-z_]{1,20}$'
    and jsonb_typeof(v) = 'number' and (v::text)::numeric between 0 and 100000), true) from jsonb_each(s) as t(k, v));
$$;

create table if not exists public.partages (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  semaine    text not null check (semaine ~ '^[0-9]{4}-W[0-9]{2}$'), -- semaine ISO, ex. 2026-W50
  stats      jsonb not null check (public.stats_valides(stats)),
  updated_at timestamptz not null default now(),
  primary key (user_id, semaine)
);
alter table public.partages enable row level security;
drop policy if exists "partages : moi et mes amis" on public.partages;
-- les amis ne voient que la semaine en cours (et la précédente, pour les fuseaux et le lundi matin) : pas d'historique
create policy "partages : moi et mes amis" on public.partages for select using (user_id = auth.uid()
  or (public.sont_amis(user_id) and semaine >= to_char(now() - interval '7 days', 'IYYY-"W"IW')));
drop policy if exists "partages : les miens" on public.partages;
create policy "partages : les miens" on public.partages for all using (user_id = auth.uid()) with check (user_id = auth.uid());
