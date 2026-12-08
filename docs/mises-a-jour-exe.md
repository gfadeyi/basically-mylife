# .exe compilé par GitHub + mises à jour automatiques

Plus besoin de compiler sur ton PC. À chaque push sur `main` :

1. GitHub Actions compile l'installeur Windows (`.exe` NSIS) sur une machine Windows ([`.github/workflows/release-desktop.yml`](../.github/workflows/release-desktop.yml)).
2. Il crée une **Release** dans le repo (onglet *Releases*) avec l'installeur à télécharger.
3. Il envoie l'installeur **signé** + un petit fichier `latest.json` sur IONOS, dans `updates/` (à côté de la version web).
4. L'appli installée vérifie ce fichier au démarrage puis toutes les 6 h. S'il y a mieux, un encart **Mise à jour disponible** apparaît en bas à droite : **Installer et redémarrer**, et c'est fini.

Numéro de version : `0.1.<numéro du build>` (ex. `0.1.12`), toujours croissant. Pour passer en `0.2.x`, change `version` dans `src-tauri/tauri.conf.json`.

> Pourquoi IONOS et pas la Release GitHub ? Ton repo est privé : ses fichiers ne sont pas téléchargeables sans être connecté, donc l'appli ne pourrait pas les lire. Sur IONOS, `latest.json` et l'installeur sont publics, mais ne contiennent rien de secret (les données sont dans Supabase, protégées par ton mot de passe).

---

## Étape 1 : générer la clé de signature (5 min, une seule fois)

L'appli n'installe une mise à jour que si elle est signée avec **ta** clé : personne d'autre ne peut te pousser un faux .exe.

Dans `C:\Users\gael-\basically-mylife` (PowerShell) :

```powershell
git pull
npm install
npx tauri signer generate -w "$env:USERPROFILE\.tauri\basically-mylife.key"
```

Il te demande un mot de passe : choisis-en un et note-le dans ton gestionnaire de mots de passe. Deux fichiers sont créés dans `C:\Users\gael-\.tauri\` :

- `basically-mylife.key` : la clé **privée**. Ne la partage jamais, ne la mets jamais dans le repo ni dans un chat. Fais-en une sauvegarde (gestionnaire de mots de passe, clé USB) : si tu la perds, les .exe déjà installés ne pourront plus se mettre à jour (il faudra réinstaller à la main une fois).
- `basically-mylife.key.pub` : la clé **publique**, elle n'est pas secrète.

## Étape 2 : les secrets GitHub

GitHub → le repo → **Settings → Secrets and variables → Actions → New repository secret** :

| Secret | Valeur |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | tout le contenu de `basically-mylife.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | le mot de passe choisi à l'étape 1 |
| `TAURI_UPDATER_PUBKEY` | tout le contenu de `basically-mylife.key.pub` |
| `UPDATE_BASE_URL` | l'adresse de ta version web + `/updates`, ex. `https://app.mondomaine.fr/updates` |

Pour copier le contenu d'un fichier sans l'afficher :

```powershell
Get-Content "$env:USERPROFILE\.tauri\basically-mylife.key" -Raw | Set-Clipboard
Get-Content "$env:USERPROFILE\.tauri\basically-mylife.key.pub" -Raw | Set-Clipboard
```

Les autres secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `IONOS_SFTP_HOST`, `IONOS_SFTP_USER`, `IONOS_SFTP_PASSWORD`, `IONOS_SFTP_DIR`) sont ceux du déploiement web ([synchro-et-web.md](synchro-et-web.md)) : rien à refaire. Le déploiement web ne touche jamais au dossier `updates/`.

## Étape 3 : premier build

GitHub → **Actions → Compiler et publier le .exe → Run workflow** (ou pousse n'importe quel changement sur `main`). Compte 10 à 15 min la première fois, ~5 min ensuite.

Quand c'est vert :

- Onglet **Releases** → `Basically myLife v0.1.N` → télécharge `basically-mylife_0.1.N_x64-setup.exe`.
- Vérifie que `https://app.mondomaine.fr/updates/latest.json` s'ouvre dans le navigateur.

Installe cet .exe **une fois à la main** sur le PC fixe et le Lenovo (il remplace celui que tu avais compilé ; tes données locales sont gardées). Windows SmartScreen peut afficher « Windows a protégé votre ordinateur » car l'installeur n'a pas de certificat payant : **Informations complémentaires → Exécuter quand même**.

Ensuite, c'est automatique : tu pousses du code, et 10 min plus tard l'appli propose la mise à jour.

## Si quelque chose cloche

| Symptôme | Cause probable |
|---|---|
| Warning « Secrets de mise à jour absents » dans le build | un des 4 secrets de l'étape 2 manque : l'installeur est compilé mais sans mise à jour auto |
| Warning « Secrets IONOS absents » | les secrets SFTP du déploiement web ne sont pas encore créés |
| Erreur « incorrect updater private key password » | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ne correspond pas à la clé |
| L'encart n'apparaît jamais | l'appli installée a été compilée sur ton PC (sans mise à jour) : installe une fois le .exe de la Release. Sinon vérifie que l'URL de `latest.json` s'ouvre |
| « Download request failed with status: 404 » | une version d'avant la 0.1.39 avait trouvé une mise à jour remplacée depuis. Quitte l'appli depuis la barre système et relance-la : elle trouvera la dernière. Le serveur garde maintenant les 5 derniers installeurs, et l'appli relit `latest.json` juste avant d'installer |
| « signature verification failed » à l'installation | `TAURI_UPDATER_PUBKEY` ne correspond pas à la clé privée : regénère les deux, remets les 3 secrets, et réinstalle une fois à la main |

`npm run desktop:build` marche toujours en local ; ce build-là ne se met simplement pas à jour tout seul.
