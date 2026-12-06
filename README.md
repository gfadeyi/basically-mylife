# Basically myLife

Hub personnel en dark mode (Bento Grid). Une seule base de code : **web** (navigateur) et **logiciel Windows .exe** (Tauri).

## Stack (et pourquoi)

| Couche | Choix | Raison |
|---|---|---|
| UI | React 19 + TypeScript + Tailwind CSS v4 | Standard, rapide à faire évoluer |
| Build | Vite 8 | SPA statique : c'est le setup recommandé par Tauri (Next.js en `output: export` perd son côté serveur, donc n'apporte rien ici) |
| Desktop | **Tauri v2** (plutôt qu'Electron) | .exe ~5-10 Mo au lieu de ~150 Mo, RAM faible, utilise WebView2 déjà présent sur Windows 10/11 |
| Données | **Dexie (IndexedDB)** local-first + synchro **Supabase** | Marche hors-ligne et instantanément ; le web et le .exe partagent les mêmes données via Supabase |

## Lancer en web

Prérequis : Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:1420
```

Build statique (déployable sur Vercel, Netlify, GitHub Pages…) : `npm run build` → dossier `dist/`.

## Lancer / construire le .exe Windows

Prérequis Windows (une fois) :
1. [Rust](https://rustup.rs) (`rustup` par défaut, cible MSVC)
2. Visual Studio Build Tools avec « Développement Desktop en C++ »
3. WebView2 (déjà installé sur Windows 10/11 à jour)

```bash
npm install
npm run desktop:dev     # fenêtre de dev avec rechargement à chaud
npm run desktop:build   # installeurs dans src-tauri/target/release/bundle/{nsis,msi}/
```

Le premier build Rust prend quelques minutes, les suivants sont rapides.

**Sans rien compiler** : GitHub Actions construit l'installeur à chaque push sur `main` (onglet *Releases*) et l'appli installée propose elle-même les mises à jour. Mise en place (clé de signature + secrets) : [docs/mises-a-jour-exe.md](docs/mises-a-jour-exe.md).

## Synchronisation web ⇄ .exe

Chaque appareil a sa base locale (IndexedDB). **Le navigateur et le .exe ont des bases séparées** : pour qu'ils partagent les mêmes données, active la synchro Supabase.

1. Crée un projet gratuit sur [supabase.com](https://supabase.com).
2. SQL Editor → colle et exécute `supabase/schema.sql` (une seule table générique `records`, protégée par RLS).
3. Authentication → Users → *Add user* : crée ton compte (e-mail + mot de passe).
4. Copie `.env.example` en `.env` et remplis `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
5. Relance `npm run dev` / reconstruis le .exe, clique sur la pastille « Cloud » en haut à droite et connecte-toi.

Synchro automatique au démarrage, toutes les 60 s et au retour sur la fenêtre. Fusion : pour un même élément, la modification la plus récente gagne ; les suppressions se propagent (suppression logique).

Sans Supabase : bouton **Exporter / Importer** (JSON) dans le même panneau.

## Architecture

```
src/
  core/
    module.ts      contrat d'un module (tables, tuiles, page)
    db.ts          base centrale Dexie + save / patch / remove / alive
    sync.ts        export/import, fusion, interface SyncAdapter
    supabase.ts    client + adaptateur Supabase
    platform.ts    détection desktop, ouverture de liens externes
  components/      Tile (Bento), panneau de synchro
  modules/
    registry.ts    liste et ordre des modules
    productivity/  raccourcis, bloc-notes, todo du jour
    career/        alternance (tracker + CV Canva)
    sport/         séances de la semaine (v0)
    gaming/        guides & builds (à venir)
src-tauri/         coquille Windows (Rust)
supabase/          schéma SQL + fonction Edge du CV
```

### Ajouter un module

1. Crée `src/modules/<id>/index.ts(x)` qui exporte un `ModuleDefinition` :
   ```ts
   export const monModule: ModuleDefinition = {
     id: "budget", name: "Budget", accent: "var(--color-sky)",
     tables: { budget_depenses: "date, categorie" },   // index Dexie en plus de id/updatedAt/deleted
     tiles: [{ id: "mois", title: "Ce mois-ci", size: "wide", component: MaTuile }],
     page: MaPage,                                     // optionnel, ouverte via #/budget
   };
   ```
2. Ajoute-le dans `src/modules/registry.ts`.
3. Si tu modifies des tables d'un module existant, incrémente `SCHEMA_VERSION` dans `src/core/db.ts`.

Tailles de tuiles : `s` (1×1), `wide` (2×1), `tall` (1×2), `l` (2×2).

Côté données, un module utilise uniquement `save`, `patch`, `remove`, `alive` (avec `useLiveQuery` pour un affichage réactif). Pas de migration Supabase à écrire : la table `records` est générique.

## Hypothèses à valider

- Raccourcis par défaut (LinkedIn, France Travail, WTTJ, Canva, GitHub, MDN, PHP.net, Claude, Instagram, YouTube, Discord) : modifiables via « Modifier ».
- Synchro cloud via Supabase avec un compte e-mail/mot de passe unique.
- Les favicons des raccourcis viennent du service public de Google (le nom de domaine lui est envoyé).
