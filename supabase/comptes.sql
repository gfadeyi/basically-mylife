-- Basically myLife : comptes sur invitation, profils et rôle propriétaire.
-- À exécuter dans Supabase > SQL Editor APRÈS schema.sql (ré-exécutable sans risque).
-- Puis : Authentication > Sign In / Providers > désactiver « Allow new users to sign up »
-- (les comptes ne se créent plus que par la fonction « inscription », avec un code valable).

-- ---------------------------------------------------------------- profils
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  role         text not null default 'user' check (role in ('owner', 'user')),
  created_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;
-- Un seul propriétaire, quoi qu'il arrive (deux inscriptions simultanées comprises).
create unique index if not exists profiles_un_seul_proprietaire on public.profiles ((true)) where role = 'owner';

-- Vrai pour le propriétaire de l'instance. security definer : lit profiles sans repasser par ses propres règles.
create or replace function public.est_proprietaire() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and role = 'owner');
$$;

drop policy if exists "profil : lecture" on public.profiles;
create policy "profil : lecture" on public.profiles for select
  using (user_id = auth.uid() or public.est_proprietaire());

drop policy if exists "profil : modification" on public.profiles;
create policy "profil : modification" on public.profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Un utilisateur ne change que son nom affiché : jamais son rôle, ni ne crée ou supprime de profil.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Profil créé avec chaque compte. Seul le tout premier profil de l'instance devient propriétaire : si le compte
-- propriétaire est supprimé un jour, aucun invité ne le devient à sa place.
create or replace function public.nouveau_profil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, role)
  values (new.id, case when exists (select 1 from public.profiles) then 'user' else 'owner' end)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists nouveau_profil on auth.users;
create trigger nouveau_profil after insert on auth.users
  for each row execute function public.nouveau_profil();

-- Comptes déjà existants : un profil chacun ; le plus ancien devient propriétaire s'il n'y en a pas.
insert into public.profiles (user_id) select id from auth.users on conflict (user_id) do nothing;
update public.profiles set role = 'owner'
  where user_id = (select id from auth.users order by created_at limit 1)
    and not exists (select 1 from public.profiles where role = 'owner');

-- ---------------------------------------------------------------- invitations
create table if not exists public.invitations (
  code       text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  note       text not null default '' check (char_length(note) <= 60),
  used_by    uuid references auth.users(id) on delete set null,
  used_at    timestamptz
);
alter table public.invitations enable row level security;

-- « Utilisé » se lit sur used_at : used_by redevient null si le compte invité est supprimé, le code ne doit pas revivre.
-- Seul le propriétaire voit, crée et retire des codes. Personne ne les « utilise » directement : c'est la fonction
-- « inscription » (clé service, côté serveur) qui passe par utiliser_invitation().
drop policy if exists "invitations : propriétaire" on public.invitations;
create policy "invitations : propriétaire" on public.invitations for select using (public.est_proprietaire());
drop policy if exists "invitations : création" on public.invitations;
create policy "invitations : création" on public.invitations for insert
  with check (public.est_proprietaire() and created_by = auth.uid() and used_by is null and used_at is null);
drop policy if exists "invitations : retrait" on public.invitations;
create policy "invitations : retrait" on public.invitations for delete using (public.est_proprietaire() and used_at is null);

revoke update on public.invitations from anon, authenticated;

-- Un code valable (pas utilisé, pas expiré) ?
create or replace function public.invitation_valable(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.invitations where code = upper(p_code) and used_at is null and expires_at > now());
$$;

-- Marque le code utilisé par ce compte, en une seule écriture (deux inscriptions simultanées : une seule gagne).
create or replace function public.utiliser_invitation(p_code text, p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.invitations set used_by = p_user, used_at = now()
    where code = upper(p_code) and used_at is null and expires_at > now();
  return found;
end $$;

-- Réservées au serveur (clé service) : un visiteur ne peut ni tester des codes en masse, ni en consommer.
revoke execute on function public.invitation_valable(text) from public, anon, authenticated;
revoke execute on function public.utiliser_invitation(text, uuid) from public, anon, authenticated;
grant execute on function public.invitation_valable(text) to service_role;
grant execute on function public.utiliser_invitation(text, uuid) to service_role;
