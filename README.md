# Basically myLife

Une petite application personnelle pour regrouper l’essentiel de mon quotidien au même endroit, pensée avant tout pour moi et deux proches, notamment pour garder une vue claire sur nos recherches d’emploi. Elle existe en version web et en application Windows.

## Pourquoi ce projet ?

J’avais envie d’un outil simple et sur mesure pour centraliser mon organisation quotidienne sans multiplier les tableurs ou les applis. L’objectif de départ était surtout de pouvoir suivre facilement l’avancement de ma recherche d’emploi, puis d’en faire profiter deux personnes de mon entourage dans la même démarche.

## Ce que j’utilise dedans au quotidien

- **Suivi de recherche d’emploi** : candidatures, relances et vue rapide de là où j’en suis.
- **Suivi sportif** : enregistrement et suivi de mes séances d’entraînement.
- **Tâches et notes** : ma liste de choses à faire et mon bloc-notes.

L’application a aussi d’autres modules, par exemple pour le budget, les cours, la météo et les transports.

## Installation rapide

### Pour utiliser l’application (Windows)

1. Va sur la page [Releases](https://github.com/gfadeyi/basically-mylife/releases).
2. Télécharge le dernier installeur (le fichier qui finit par `-setup.exe`).
3. Lance-le et ouvre l’application.
4. Ensuite, l’application propose elle-même les mises à jour.

### Pour lancer le projet en local (dev)

Il faut Node.js 22.12 ou plus récent.

```bash
git clone https://github.com/gfadeyi/basically-mylife.git
cd basically-mylife
npm install
npm run dev
```

La version web s’ouvre sur http://localhost:1420. Sans configuration Supabase, les données restent en local.

Pour la suite : [variables d’environnement, Supabase et build de l’installeur](docs/synchro-et-web.md), [publication d’une release et mises à jour](docs/mises-a-jour-exe.md).

## Ce que ce projet m’a appris

- **Distribuer un logiciel** : créer un installeur, publier des GitHub Releases et mettre en place les mises à jour.
- **Backend avec Supabase** : une prise en main pas évidente au début, qui m’a poussé à lire la doc, tester et mieux comprendre la partie base de données et authentification.

## Stack

- React 19, TypeScript, Tailwind CSS v4 et Vite 8
- Tauri v2 pour l’application Windows
- Dexie (IndexedDB) pour les données en local
- Supabase pour la synchronisation et les comptes
- GitHub Actions pour construire l’installeur et publier les releases
