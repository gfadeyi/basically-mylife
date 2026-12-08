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

// ---------------------------------------------------------------- social : amis par code, partage des totaux de la semaine
{
  const db = await base();
  await db.exec(SQL("comptes.sql"));
  await db.exec(SQL("social.sql"));
  await db.exec(SQL("social.sql")); // ré-exécutable
  for (const [id, quand] of [[O, "2026-01-01"], [A, "2026-02-01"], [B, "2026-03-01"]]) await ajouterCompte(db, id, quand);
  const code = async (id: string) => (await db.query<{ c: string }>("select code_ami c from profiles where user_id = $1", [id])).rows[0].c;
  const cA = await code(A), cB = await code(B);
  assert.match(cA, /^[0-9A-F]{10}$/);
  assert.notEqual(cA, cB);
  const demande = async (c: string) => (await db.query<{ r: string }>("select public.demander_ami($1) r", [c])).rows[0].r;
  const stats = '{"seances": 3, "etude_min": 120}';
  const SEM = (await db.query<{ s: string }>(`select to_char(now(), 'IYYY-"W"IW') s`)).rows[0].s; // semaine en cours

  // sans amitié : rien de l'autre n'est visible
  await en(db, B);
  await db.query("insert into partages (semaine, stats) values ($1, $2)", [SEM, stats]);
  await en(db, A);
  assert.equal((await db.query("select * from partages")).rows.length, 0);
  assert.equal((await db.query("select * from profiles where user_id = $1", [B])).rows.length, 0);
  await refuse(db.query("insert into amis (de, vers, accepte) values ($1, $2, true)", [A, B])); // pas de raccourci
  await refuse(db.query("insert into partages (user_id, semaine, stats) values ($1, $2, $3)", [B, SEM, stats]));
  await refuse(db.query("insert into partages (semaine, stats) values ('2026-W50', '{\"x\": \"texte\"}')"), /check constraint/);
  await refuse(db.query("insert into partages (semaine, stats) values ('2026-W50', '{\"x\": -1}')"), /check constraint/);
  await refuse(db.query("insert into partages (semaine, stats) values ('semaine', $1)", [stats]), /check constraint/);
  await en(db, "anon");
  await refuse(db.query("select public.demander_ami($1)", [cB]));

  // demande : code inconnu ou le sien -> même réponse ; puis la demande est visible des deux, sans partage
  await en(db, A);
  assert.equal(await demande("0000000000"), "introuvable");
  assert.equal(await demande(cA), "introuvable");
  assert.equal(await demande(` ${cB.toLowerCase()} `), "envoye");
  assert.equal(await demande(cB), "deja");
  assert.equal((await db.query("select * from profiles where user_id = $1", [B])).rows.length, 1); // son nom, pour la demande
  assert.equal((await db.query("select * from partages")).rows.length, 0); // pas encore amis
  await db.query("update amis set accepte = true"); // A ne peut pas accepter sa propre demande
  assert.equal((await db.query<{ accepte: boolean }>("select accepte from amis")).rows[0].accepte, false);
  await en(db, O);
  assert.equal((await db.query("select * from amis")).rows.length, 0); // le propriétaire ne voit pas les amitiés des autres
  assert.equal((await db.query("select * from partages")).rows.length, 0);

  // B accepte : chacun voit les totaux de l'autre, et seulement ceux-là
  await en(db, B);
  await db.query("update amis set accepte = true where de = $1", [A]);
  await en(db, A);
  assert.deepEqual((await db.query<{ stats: unknown }>("select stats from partages")).rows.map((r) => r.stats), [{ seances: 3, etude_min: 120 }]);
  await db.query("update partages set stats = '{}'"); // ne modifie pas ceux de B
  await db.query("delete from partages");
  await en(db, B);
  assert.equal((await db.query("select * from partages")).rows.length, 1);
  // demande croisée : déjà amis
  assert.equal(await demande(cA), "deja");
  // pas d'historique : une ancienne semaine de B reste invisible pour A
  await db.query("insert into partages (semaine, stats) values ('2020-W01', $1)", [stats]);
  await en(db, A);
  assert.equal((await db.query("select * from partages where semaine = '2020-W01'")).rows.length, 0);
  await en(db, B);
  // retirer l'ami : plus rien de visible
  await en(db, A);
  await db.query("delete from amis");
  assert.equal((await db.query("select * from partages")).rows.length, 0);
  // demande dans les deux sens : la seconde accepte directement
  await en(db, B);
  assert.equal(await demande(cA), "envoye");
  await en(db, A);
  assert.equal(await demande(cB), "accepte");
  assert.equal((await db.query("select * from partages")).rows.length, 1);
  // une seule ligne par paire, même en insérant directement dans les deux sens (serveur)
  await db.exec("reset role");
  await refuse(db.query("insert into amis (de, vers) values ($1, $2), ($2, $1)", [O, B]), /duplicate key|unique/);
  console.log("check-rls (social : amis, partages) : OK");

  // défis : A (ami de B) crée un défi et y inscrit B ; O, ni ami ni participant, ne voit rien
  const C = "00000000-0000-0000-0000-00000000000e";
  await ajouterCompte(db, C, "2026-05-01");
  await en(db, A);
  const id = (await db.query<{ id: string }>("insert into defis (titre, metrique, objectif, semaine) values ('3 séances', 'seances', 3, $1) returning id", [SEM])).rows[0].id;
  await db.query("insert into defi_participants (defi_id, user_id) values ($1, $2), ($1, $3)", [id, A, B]);
  await refuse(db.query("insert into defi_participants (defi_id, user_id) values ($1, $2)", [id, C])); // pas son ami
  await refuse(db.query("insert into defis (createur, titre, metrique, objectif, semaine) values ($1, 'x', 'seances', 1, $2)", [B, SEM]));
  await refuse(db.query("insert into defis (titre, metrique, objectif, semaine) values ('x', 'poids', 1, $1)", [SEM]), /check constraint/);
  await refuse(db.query("update defis set objectif = 1"));
  await refuse(db.query("insert into defis (titre, metrique, objectif, semaine) values ('x', 'seances', 1, '2020-W01')")); // semaine passée
  const prog = async () => (await db.query<{ nom: string; valeur: string | null }>("select nom, valeur from public.progression_defi($1) order by nom", [id])).rows;
  // B partage (3 séances) ; A ne partage pas : sa valeur reste inconnue
  assert.deepEqual((await prog()).map((r) => (r.valeur === null ? null : Number(r.valeur))).sort(), [3, null]);
  await en(db, B);
  assert.equal((await db.query("select * from defis")).rows.length, 1);
  assert.equal((await db.query("select * from defi_participants")).rows.length, 2);
  await refuse(db.query("insert into defi_participants (defi_id, user_id) values ($1, $2)", [id, C])); // seul le créateur inscrit
  await db.query("delete from defis"); // pas le créateur : rien ne s'efface
  assert.equal((await db.query("select * from defis")).rows.length, 1);
  for (const qui of [O, C]) {
    await en(db, qui);
    assert.equal((await db.query("select * from defis")).rows.length, 0);
    assert.equal((await db.query("select * from defi_participants")).rows.length, 0);
    assert.equal((await prog()).length, 0);
  }
  // C, ami de A mais pas de B, rejoint le défi et partage : B ne voit ni son nom ni sa valeur
  await en(db, C);
  await db.query("insert into partages (semaine, stats) values ($1, '{\"seances\": 9}')", [SEM]);
  await db.exec("reset role");
  await db.query("insert into amis (de, vers, accepte) values ($1, $2, true)", [A, C]);
  await db.query("update profiles set display_name = 'Cam' where user_id = $1", [C]);
  await en(db, A);
  await db.query("insert into defi_participants (defi_id, user_id) values ($1, $2)", [id, C]);
  assert.ok((await prog()).some((r) => r.nom === "Cam" && Number(r.valeur) === 9)); // A est son ami
  await en(db, B);
  const vuParB = await prog();
  assert.equal(vuParB.length, 3);
  assert.ok(!vuParB.some((r) => r.nom === "Cam" || Number(r.valeur) === 9));
  assert.ok(vuParB.some((r) => r.nom === "Participant" && r.valeur === null));
  // B quitte le défi : il ne le voit plus
  await en(db, B);
  await db.query("delete from defi_participants where user_id = $1", [B]);
  assert.equal((await db.query("select * from defis")).rows.length, 0);
  await en(db, A);
  await db.query("delete from defis");
  assert.equal((await db.query("select * from defi_participants")).rows.length, 0);
  console.log("check-rls (défis) : OK");
}


// ---------------------------------------------------------------- entretien quotidien : purge et sauvegardes serveur
{
  const db = await base();
  await db.exec(SQL("comptes.sql"));
  await db.exec(SQL("entretien.sql"));
  await db.exec(SQL("entretien.sql")); // ré-exécutable (sans pg_cron ici : la planification est ignorée)
  await ajouterCompte(db, A, "2026-02-01");
  await ajouterCompte(db, B, "2026-03-01");
  const J = 86_400_000;
  const maintenant = Date.now();
  await en(db, A);
  const ecrire = (id: string, deleted: number, data: object, updated = maintenant - 40 * J) =>
    db.query("insert into records (table_name, id, updated_at, deleted, data) values ('todos', $1, $2, $3, $4)", [id, updated, deleted, JSON.stringify({ id, updatedAt: updated, deleted, ...data })]);
  await ecrire("vivant", 0, { title: "garder" });
  await ecrire("vieux", 1, { title: "secret", deletedAt: maintenant - 31 * J });
  await ecrire("recent", 1, { title: "corbeille", deletedAt: maintenant - 5 * J });
  await ecrire("ancien-format", 1, { title: "sans deletedAt" }); // supprimé avant deletedAt : on prend updated_at (40 j)
  await ecrire("abime", 1, { title: "date texte", deletedAt: "hier" }, maintenant - 2 * J); // deletedAt illisible : updated_at (2 j)
  await ecrire("enorme", 1, { title: "date hors limites", deletedAt: 1e20 }); // ne doit pas faire échouer la purge de tous : updated_at (40 j)
  await ecrire("horloge", 1, { title: "appareil en avance", deletedAt: maintenant - 60 * J }, maintenant + 5 * J); // horloge de l'appareil en avance
  await en(db, B);
  await db.query("insert into records (table_name, id, updated_at, data) values ('notes', 'n1', 1, '{\"id\":\"n1\",\"text\":\"de B\"}')");

  // personne ne lance l'entretien ni n'écrit une sauvegarde depuis l'appli
  for (const f of ["entretien_purge", "entretien_sauvegarde"]) await refuse(db.query(`select public.${f}()`));
  await refuse(db.query("insert into sauvegardes_serveur (user_id, jour, donnees, lignes, taille) values ($1, current_date, '{}', 0, 0)", [B]));
  await en(db, "anon");
  for (const f of ["entretien_purge", "entretien_sauvegarde"]) await refuse(db.query(`select public.${f}()`));

  // le serveur (pg_cron tourne en propriétaire) : deux passages le même jour ne font qu'une sauvegarde
  await db.exec("reset role");
  const entretien = () => db.exec("select public.entretien_purge(); select public.entretien_sauvegarde();");
  await entretien();
  await entretien();
  const lignes = async () => Object.fromEntries((await db.query<{ id: string; data: Record<string, unknown>; updated_at: string }>(
    "select id, data, updated_at from records where user_id = $1", [A])).rows.map((r) => [r.id, r]));
  const r = await lignes();
  assert.equal(r.vivant.data.title, "garder");
  assert.equal(r.recent.data.title, "corbeille");
  assert.equal(r.abime.data.title, "date texte");
  assert.equal(Number(r.horloge.updated_at), maintenant + 5 * J + 1, "purgée malgré une date d'appareil dans le futur");
  assert.equal(r.horloge.data.updatedAt, maintenant + 5 * J + 1);
  for (const id of ["vieux", "ancien-format", "horloge", "enorme"]) {
    assert.equal(r[id].data.title, undefined, `${id} : contenu vidé`);
    assert.equal(r[id].data.purged, 1);
    assert.equal(r[id].data.deleted, 1);
    assert.ok(Number(r[id].updated_at) >= maintenant, `${id} : date avancée, la synchro l'envoie aux appareils`);
  }
  assert.equal(r.vieux.data.deletedAt, maintenant - 31 * J);
  const avant = Number(r.vieux.updated_at);
  await entretien();
  assert.equal(Number((await lignes()).vieux.updated_at), avant, "une pierre tombale n'est pas re-purgée");

  // chacun ne voit que sa sauvegarde, au format d'export de l'appli
  await en(db, A);
  const s = (await db.query<{ donnees: { app: string; tables: Record<string, { id: string }[]> }; lignes: number; taille: number }>("select donnees, lignes, taille from sauvegardes_serveur")).rows;
  assert.equal(s.length, 1);
  assert.equal(s[0].donnees.app, "basically-mylife");
  assert.deepEqual(s[0].donnees.tables.todos.map((x) => x.id), ["vivant"]); // les supprimés n'y sont pas (corbeille vidée = plus de copie)
  assert.equal(s[0].lignes, 1);
  assert.ok(s[0].taille > 0);
  assert.ok(!/secret|corbeille/.test(JSON.stringify(s[0].donnees)), "rien de supprimé dans la sauvegarde");
  await refuse(db.query("update sauvegardes_serveur set lignes = 0"));
  await refuse(db.query("delete from sauvegardes_serveur"));
  await db.exec("reset role");
  assert.equal((await db.query("select * from sauvegardes_serveur")).rows.length, 2, "un compte ne peut pas effacer ses sauvegardes");
  await en(db, B);
  assert.deepEqual((await db.query<{ donnees: { tables: object } }>("select donnees from sauvegardes_serveur")).rows.map((x) => Object.keys(x.donnees.tables)), [["notes"]]);

  // 7 jours gardés
  await db.exec("reset role");
  await db.query("insert into sauvegardes_serveur (user_id, jour, donnees, lignes, taille) select $1, current_date - g, '{}', 0, 0 from generate_series(1, 10) g", [A]);
  await db.query("select public.entretien_sauvegarde()");
  assert.equal(Number((await db.query<{ n: string }>("select count(*) n from sauvegardes_serveur where user_id = $1", [A])).rows[0].n), 7);
  // un compte dont la sauvegarde échoue ne prive pas les autres de la leur
  await db.query("delete from sauvegardes_serveur");
  await db.exec(`alter table sauvegardes_serveur add constraint echec_test check (user_id <> '${B}')`);
  assert.equal((await db.query<{ n: number }>("select public.entretien_sauvegarde() n")).rows[0].n, 1);
  assert.deepEqual((await db.query<{ user_id: string }>("select user_id from sauvegardes_serveur")).rows.map((x) => x.user_id), [A]);
  await db.exec("alter table sauvegardes_serveur drop constraint echec_test");
  console.log("check-rls (entretien : purge, sauvegardes) : OK");
}
