# Synchro entre tous tes appareils + version web sur IONOS

Objectif : les mêmes données partout (PC fixe, Lenovo, navigateur à l'école), sans rien faire à la main.

```
PC fixe (.exe)  ─┐
Lenovo (.exe)   ─┼──►  Supabase (base en ligne, gratuite)  ◄── navigateur (https://app.ton-domaine.fr sur IONOS)
École (web)     ─┘
```

- Chaque appareil garde une copie locale : l'appli marche même sans Internet, puis rattrape au retour du réseau.
- Supabase fait le lien : une modif sur un appareil arrive sur les autres en quelques secondes (temps réel), sinon au plus tard en 60 s.
- IONOS sert seulement à **héberger la version web** (des fichiers statiques). Il ne stocke pas tes données : c'est Supabase qui s'en charge. Tu n'as donc pas besoin de cloner le repo à l'école : tu ouvres l'URL et tu te connectes.

---

## Étape 1 : créer la base Supabase (10 min, une seule fois)

1. Va sur <https://supabase.com>, crée un compte puis **New project** (offre Free). Région : *West EU (Paris)* ou *Central EU (Frankfurt)*. Note le mot de passe de base de données dans ton gestionnaire de mots de passe (tu n'en auras pas besoin dans l'appli).
2. **SQL Editor** → *New query* → colle tout le contenu de [`supabase/schema.sql`](../supabase/schema.sql) → **Run**. Message attendu : *Success. No rows returned*. (Tu peux le relancer sans risque après une mise à jour.)
3. **Authentication → Users → Add user → Create new user** : ton e-mail + un mot de passe solide, coche *Auto Confirm User*.
4. **Authentication → Sign In / Providers** (ou *Settings* selon la version) : désactive **Allow new users to sign up**. Ainsi personne d'autre ne peut se créer un compte sur ta base, même si l'URL du site web est publique.
5. **Project Settings → API** (ou *Data API* / *API Keys*) : copie
   - l'**URL du projet** (`https://xxxx.supabase.co`)
   - la clé **anon / publishable** (jamais la clé *service_role / secret*).

   La clé anon peut être publique : sans ton e-mail + mot de passe, elle ne donne accès à rien (règle RLS « chacun ne voit que ses lignes »).

> Bon à savoir : un projet gratuit Supabase se met en pause après 7 jours sans aucune activité. Les données sont conservées ; il suffit de cliquer *Restore project* dans le tableau de bord. Tant que tu ouvres l'appli régulièrement, ça n'arrive pas.

## Étape 2 : brancher le PC fixe

Dans `C:\Users\gael-\basically-mylife` :

```powershell
git pull
copy .env.example .env
notepad .env        # colle l'URL et la clé anon, enregistre
npm install
npm run dev         # vérifie en web : http://localhost:1420
```

Clique sur la pastille **Cloud : non connecté** en haut à droite → connecte-toi. Elle passe à **Synchronisé**. Tes données déjà saisies sur ce PC sont envoyées au premier passage.

Puis reconstruis le .exe (les valeurs du `.env` sont intégrées au moment du build) :

```powershell
npm run desktop:build
```

Installe `src-tauri\target\release\bundle\nsis\Basically myLife_0.1.0_x64-setup.exe` et connecte-toi aussi dans le .exe (le navigateur et le .exe ont chacun leur base locale, la synchro les met d'accord).

## Étape 3 : le Lenovo

Deux options, la première est la plus simple :

- **Copier l'installeur** : prends le `...x64-setup.exe` construit à l'étape 2 (clé USB, OneDrive…) et installe-le sur le Lenovo. Il contient déjà la config Supabase : tu te connectes, tout arrive. Pas besoin de Node ni de Rust.
- **Cloner le repo** (si tu veux aussi développer sur le Lenovo) : `git clone`, recrée le `.env` avec les mêmes valeurs (il n'est pas dans Git, c'est voulu), puis `npm install` et `npm run dev` ou `npm run desktop:build` (Rust ≥ 1.94 + Build Tools C++ requis, comme sur le fixe).

## Étape 4 : la version web sur IONOS (pour l'école ou n'importe quel PC)

Le plus propre est un **sous-domaine dédié**, par exemple `app.<ton-domaine>` (le domaine de BibliOccaz ou un autre que tu as chez IONOS). BibliOccaz n'est pas touché : l'appli vit dans son propre dossier.

### 4a. Préparer IONOS (une fois)

1. Espace client IONOS → **Hébergement** → ton pack → **Domaines & SSL** (ou *Domaines*) → **Créer un sous-domaine** : `app`.
2. Fais pointer ce sous-domaine vers un **nouveau dossier** de l'espace web, par exemple `/basically-mylife`.
3. Active le **certificat SSL** sur ce sous-domaine (inclus dans les packs IONOS). L'appli force le HTTPS.
   Variante : Cloudflare (gratuit) en proxy devant IONOS, en SSL *Flexible*. Le `.htaccess` en tient compte (en-tête `X-Forwarded-Proto`), donc pas de boucle de redirection.
4. **Hébergement → SFTP & SSH** : note le *serveur* (ex. `access-xxxx.webspace-host.com`), l'*utilisateur*, et définis/retrouve le *mot de passe*. Le plus sûr : crée un **utilisateur SFTP séparé** pour cette appli si ton pack le permet.

### 4b. Déploiement automatique depuis GitHub (recommandé)

Le workflow [`.github/workflows/deploy-web.yml`](../.github/workflows/deploy-web.yml) reconstruit le site et l'envoie sur IONOS **à chaque push sur `main`**. La version web est donc toujours à jour avec le code.

Dans GitHub → le repo → **Settings → Secrets and variables → Actions → New repository secret**, crée :

| Secret | Valeur |
|---|---|
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | clé anon / publishable |
| `IONOS_SFTP_HOST` | serveur SFTP IONOS (sans `sftp://`) |
| `IONOS_SFTP_USER` | utilisateur SFTP |
| `IONOS_SFTP_PASSWORD` | mot de passe SFTP |
| `IONOS_SFTP_DIR` | le dossier dédié, ex. `/basically-mylife` |

⚠️ `IONOS_SFTP_DIR` doit être **le dossier dédié à l'appli** : le déploiement remplace son contenu par le build (fichiers en trop supprimés, sauf le sous-dossier `updates/` réservé aux mises à jour du .exe). Le workflow refuse la racine de l'hébergement, mais ne mets pas non plus le dossier de BibliOccaz.

Ensuite : onglet **Actions** → *Déployer la version web* → **Run workflow** (ou fais simplement un push). Après ~1 min, ouvre `https://app.<ton-domaine>` et connecte-toi.

Tant que les secrets ne sont pas créés, le workflow s'arrête proprement sans rien envoyer.

### 4c. Variante manuelle (sans GitHub Actions)

```powershell
npm run build
```

Puis envoie le **contenu** du dossier `dist\` (y compris le fichier caché `.htaccess`) dans le dossier `/basically-mylife` avec FileZilla (protocole SFTP, port 22).

### Alternative si IONOS ne convient pas

Cloudflare Pages, Netlify ou Vercel hébergent ce genre de site gratuitement : commande de build `npm run build`, dossier `dist`, et les deux variables `VITE_SUPABASE_*`. IONOS a l'avantage d'utiliser ton domaine existant sans nouveau compte.

## Étape 5 : ouvrir l'appli à d'autres personnes (comptes sur invitation)

Chaque compte a ses propres données : la règle d'accès de Supabase (RLS) empêche tout compte de lire celles d'un autre.

1. Supabase > SQL Editor : exécuter `supabase/comptes.sql` (après `schema.sql` ; ré-exécutable).
   Le compte le plus ancien devient **propriétaire** : c'est lui qui crée les codes d'invitation.
2. Déployer la fonction d'inscription :
   `supabase functions deploy inscription --no-verify-jwt`
3. Supabase > Authentication > Sign In / Providers : **désactiver « Allow new users to sign up »**.
   Les comptes ne se créent plus que par la fonction, avec un code valable (8 caractères, 30 jours, une seule utilisation).
4. La personne invitée ouvre l'appli > « Cloud : non connecté » > « J'ai un code d'invitation ».

Sur un appareil partagé : quand un autre compte se connecte, les données du compte précédent sont mises de côté
(sauvegarde locale à son nom, invisible des autres comptes) puis retirées de l'appareil ; rien n'est envoyé au nouveau compte.

## Étape 6 : amis et classement

Supabase > SQL Editor : exécuter `supabase/social.sql` (après `comptes.sql` ; ré-exécutable).
Chaque compte reçoit un **code ami** (page Amis). Deux personnes ne voient rien l'une de l'autre tant que la demande
n'est pas acceptée ; ensuite, seulement le nom visible et, si chacun l'a activé, 4 totaux de la semaine.
Le même fichier crée les **défis de la semaine** : visibles des seuls participants, inscrits par le créateur parmi ses amis.

## Étape 7 : sauvegarde quotidienne et purge côté serveur

Supabase > SQL Editor : exécuter `supabase/entretien.sql` (après `schema.sql` ; ré-exécutable). Chaque nuit (UTC) :

- **3 h 17, purge** : les éléments supprimés depuis plus de 30 jours sont vidés de leur contenu, comme sur les appareils, même
  pour un compte dont aucun appareil ne s'ouvre plus. La marque de suppression reste, pour la synchro ;
- **3 h 27, sauvegarde** : une copie des éléments de chaque compte, **sans les éléments supprimés** (une corbeille
  vidée ne reste pas dans les copies), gardée 7 jours. Un compte dont la copie échoue est signalé dans l'historique
  de pg_cron, sans bloquer les autres. Dans l'appli : Données → « Sauvegardes du
  serveur », avec « Récupérer » (remet ce qui manque, sans rien écraser de plus récent) et « Télécharger ».

Chaque compte ne lit que ses propres sauvegardes ; personne ne peut en écrire ni lancer l'entretien depuis l'appli.
Pour vérifier : `select jobname, schedule from cron.job;`. Pour lancer tout de suite :
`select public.entretien_purge(); select public.entretien_sauvegarde();`.
**Place** : 7 copies des données vivantes s'ajoutent à la base (plan gratuit : 500 Mo pour tout le projet). Pour
surveiller : `select pg_size_pretty(pg_total_relation_size('public.sauvegardes_serveur')), pg_size_pretty(pg_database_size(current_database()));`.
La copie est rangée dans la même base : elle protège d'une fausse manœuvre ou d'un bug de synchro, pas d'une perte du
projet Supabase lui-même. Contre ce dernier cas, il reste l'export JSON de l'appli (Données → Exporter).

## Vérifier que la synchro marche (2 min)

1. Sur le PC fixe, ajoute une todo « test synchro ».
2. Sur le site web (ou le Lenovo), elle apparaît en quelques secondes (pastille **Synchronisé**).
3. Coche-la sur le web : elle se coche sur le PC fixe.
4. Coupe le Wi-Fi d'un appareil, modifie une note, rallume : la modif part toute seule.

En cas de pastille **Erreur de synchro**, clique dessus : le message exact s'affiche. Cas courants :
- `relation "records" does not exist` → l'étape 1.2 n'a pas été faite sur ce projet.
- `Invalid login credentials` → e-mail / mot de passe du compte créé en 1.3.
- Rien ne se passe sur le web → vérifie que les secrets `VITE_SUPABASE_*` sont bien créés, puis relance le workflow.

## Téléphone (appli installée sur l'écran d'accueil)

- Sur iPhone, l'appli installée a **son propre stockage, séparé de Safari** : il faut s'y connecter une fois (bouton « Cloud » ou bandeau orange), même si on l'est déjà dans Safari. La session reste ensuite ouverte.
- Tant qu'un appareil n'est pas connecté, un bandeau orange l'indique en haut de l'accueil : ce qui est affiché n'est alors pas partagé.
- La synchro est automatique : à l'ouverture, au retour sur l'appli, ~1 s après chaque modification, quand l'appli passe en arrière-plan, toutes les 30 s et en temps réel.
- « Tout resynchroniser » (panneau Cloud) récupère tout le cloud et renvoie toutes les données de l'appareil : utile si un appareil semble en retard.
- Si la session se perd souvent : Supabase > Authentication > Sessions (ou Settings) > augmenter « Refresh token reuse interval » (ex. 60 s). Un téléphone suspendu pendant un rafraîchissement de jeton peut sinon être déconnecté.

## Comment la fusion fonctionne

- Pour un même élément, la **modification la plus récente gagne** ; les suppressions se propagent.
- Le serveur horodate chaque écriture avec **sa propre horloge** : un PC dont l'heure est décalée ne fait pas « disparaître » des modifs.
- La base refuse qu'une version plus ancienne écrase une plus récente, même si deux appareils synchronisent au même moment.
- Les raccourcis de départ ont des identifiants fixes : installer l'appli sur un nouvel appareil ne crée pas de doublons.
