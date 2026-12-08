// Règles d'accès Supabase (RLS) testées sur un vrai Postgres en mémoire (PGlite) : on exécute les fichiers SQL du dépôt
// et on joue chaque rôle (visiteur, utilisateur, propriétaire, serveur). Aucune base réelle n'est touchée.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const SQL = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf-8");

// Le strict nécessaire de ce que Supabase fournit : rôles, schéma auth, auth.uid() lu dans le jeton.
const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

const O = "00000000-0000-0000-0000-00000000000a"; // propriétaire (premier compte)
const A = "00000000-0000-0000-0000-00000000000b";
const B = "00000000-0000-0000-0000-00000000000c";

async function base() {
  const db = new PGlite();
  await db.exec(SUPABASE);
  await db.exec(SQL("schema.sql"));
  return db;
}
/** Joue un rôle : un utilisateur connecté (id), « anon » ou « service_role ». */
async function en(db: PGlite, qui: string) {
  await db.exec("reset role");
  const role = qui === "anon" || qui === "service_role" ? qui : "authenticated";
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [role === "authenticated" ? qui : ""]);
  await db.exec(`set role ${role}`);
}
const refuse = async (p: Promise<unknown>, motif = /permission denied|row-level security/) => {
  await assert.rejects(p, (e: Error) => motif.test(e.message), "aurait dû être refusé");
};
const ajouterCompte = (db: PGlite, id: string, quand: string) =>
  db.query("insert into auth.users (id, email, created_at) values ($1, $2, $3)", [id, `${id.slice(-1)}@exemple.test`, quand]);

// ---------------------------------------------------------------- comptes créés après l'installation
{
  const db = await base();
  await db.exec(SQL("comptes.sql"));
  await db.exec(SQL("comptes.sql")); // ré-exécutable
  await ajouterCompte(db, O, "2026-01-01");
  await ajouterCompte(db, A, "2026-02-01");
  await ajouterCompte(db, B, "2026-03-01");

  // records : chacun ne voit et n'écrit que ses lignes
  await en(db, A);
  await db.query("insert into records (table_name, id, updated_at, data) values ('todos', 't1', 1, '{}')");
  assert.equal((await db.query("select * from records")).rows.length, 1);
  await en(db, B);
  assert.equal((await db.query("select * from records")).rows.length, 0);
  await refuse(db.query("insert into records (user_id, table_name, id, updated_at, data) values ($1, 'todos', 'x', 1, '{}')", [A]));
  await db.query("update records set data = '{\"pirate\":1}'"); // ne touche rien : la ligne de A est invisible
  await en(db, A);
  assert.deepEqual((await db.query<{ data: unknown }>("select data from records")).rows[0].data, {});

  // profils : créés avec le compte, le premier est propriétaire
  await en(db, O);
  assert.deepEqual((await db.query<{ user_id: string; role: string }>("select user_id, role from profiles order by created_at, user_id")).rows.map((r) => r.role).sort(), ["owner", "user", "user"]);
  assert.equal((await db.query<{ v: boolean }>("select public.est_proprietaire() v")).rows[0].v, true);
  await en(db, A);
  assert.equal((await db.query<{ v: boolean }>("select public.est_proprietaire() v")).rows[0].v, false);
  assert.deepEqual((await db.query<{ user_id: string }>("select user_id from profiles")).rows.map((r) => r.user_id), [A]); // le sien seulement
  await db.query("update profiles set display_name = 'Alex' where user_id = $1", [A]);
  assert.equal((await db.query<{ display_name: string }>("select display_name from profiles")).rows[0].display_name, "Alex");
  await refuse(db.query("update profiles set role = 'owner' where user_id = $1", [A]));
  await refuse(db.query("insert into profiles (user_id, role) values ($1, 'owner')", [B]));
  await refuse(db.query("delete from profiles"));
  await db.query("update profiles set display_name = 'pirate' where user_id = $1", [B]); // invisible : rien
  await en(db, B);
  assert.equal((await db.query<{ display_name: string }>("select display_name from profiles")).rows[0].display_name, "");

  // invitations : réservées au propriétaire
  await en(db, A);
  await refuse(db.query("insert into invitations (code) values ('ABCDEFGH')"));
  await en(db, O);
  await db.query("insert into invitations (code, note) values ('ABCDEFGH', 'pour Sam')");
  await db.query("insert into invitations (code, expires_at) values ('ZZZZ2345', now() - interval '1 day')");
  await refuse(db.query("insert into invitations (code) values ('abc')"), /check constraint/);
  await refuse(db.query("insert into invitations (code, created_by) values ('QQQQ2345', $1)", [A]));
  await en(db, A);
  assert.equal((await db.query("select * from invitations")).rows.length, 0);
  await refuse(db.query("select public.utiliser_invitation('ABCDEFGH', $1)", [A]));
  await refuse(db.query("select public.invitation_valable('ABCDEFGH')"));
  await en(db, "anon");
  await refuse(db.query("select public.invitation_valable('ABCDEFGH')"));
  assert.equal((await db.query("select * from invitations")).rows.length, 0);

  // serveur (fonction « inscription ») : un code ne sert qu'une fois, pas après expiration
  await en(db, "service_role");
  const ok = async (sql: string, p: unknown[] = []) => (await db.query<{ v: boolean }>(sql, p)).rows[0].v;
  assert.equal(await ok("select public.invitation_valable('abcdefgh') v"), true); // casse indifférente
  assert.equal(await ok("select public.invitation_valable('ZZZZ2345') v"), false); // expiré
  assert.equal(await ok("select public.utiliser_invitation('ABCDEFGH', $1) v", [B]), true);
  assert.equal(await ok("select public.utiliser_invitation('ABCDEFGH', $1) v", [A]), false); // déjà pris
  assert.equal(await ok("select public.invitation_valable('ABCDEFGH') v"), false);
  assert.equal(await ok("select public.utiliser_invitation('ZZZZ2345', $1) v", [A]), false);

  // un code utilisé ne se retire plus (trace de qui a invité qui)
  await en(db, O);
  await db.query("delete from invitations where code = 'ABCDEFGH'");
  assert.equal((await db.query("select * from invitations where code = 'ABCDEFGH'")).rows.length, 1);
  await db.query("delete from invitations where code = 'ZZZZ2345'");
  assert.equal((await db.query("select * from invitations where code = 'ZZZZ2345'")).rows.length, 0);
  // compte invité supprimé : son code reste utilisé (ni réutilisable, ni retirable)
  await db.exec("reset role");
  await db.query("delete from auth.users where id = $1", [B]);
  await en(db, "service_role");
  assert.equal(await ok("select public.invitation_valable('ABCDEFGH') v"), false);
  assert.equal(await ok("select public.utiliser_invitation('ABCDEFGH', $1) v", [A]), false);
  await en(db, O);
  await db.query("delete from invitations where code = 'ABCDEFGH'");
  assert.equal((await db.query("select * from invitations where code = 'ABCDEFGH'")).rows.length, 1);
  await refuse(db.query("insert into invitations (code, used_at) values ('MMMM2345', now())"));
  // compte propriétaire supprimé : le compte suivant ne devient pas propriétaire
  await db.exec("reset role");
  await db.query("delete from auth.users where id = $1", [O]);
  const D = "00000000-0000-0000-0000-00000000000d";
  await ajouterCompte(db, D, "2026-04-01");
  assert.equal((await db.query<{ role: string }>("select role from profiles where user_id = $1", [D])).rows[0].role, "user");
  assert.equal((await db.query("select * from profiles where role = 'owner'")).rows.length, 0);
  await refuse(db.query("update profiles set role = 'owner'"), /duplicate key|unique/); // jamais deux propriétaires
  console.log("check-rls (comptes, invitations, records) : OK");
}

// ---------------------------------------------------------------- installation sur une instance qui a déjà des comptes
{
  const db = await base();
  await ajouterCompte(db, A, "2026-02-01");
  await ajouterCompte(db, O, "2026-01-01"); // le plus ancien, même ajouté après
  await db.exec(SQL("comptes.sql"));
  await en(db, O);
  assert.equal((await db.query<{ v: boolean }>("select public.est_proprietaire() v")).rows[0].v, true);
  await db.exec("reset role");
  await ajouterCompte(db, B, "2026-03-01");
  await db.exec(SQL("comptes.sql")); // ré-exécuté : ne change pas de propriétaire
  assert.deepEqual((await db.query<{ role: string }>("select role from profiles where user_id = $1", [B])).rows[0].role, "user");
  assert.equal((await db.query("select * from profiles where role = 'owner'")).rows.length, 1);
  console.log("check-rls (reprise d'une instance existante) : OK");
}
