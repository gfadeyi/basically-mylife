# Module Carrière : tracker d'alternance + veille d'offres

Ouvre `#/career` dans l'app (ou clique sur une tuile Carrière).

## Ce que fait le module
- **Candidatures** en kanban (À postuler → Postulé → Relancé → Entretien → Offre / Refusé / Abandonné).
  Glisser une carte change son statut et l'inscrit dans l'historique.
- **Relances automatiques** : passer en « Postulé » fixe la date d'envoi et une relance à J+7 ;
  « J'ai relancé » replanifie à J+7 ; Offre / Refusé / Abandonné effacent la relance.
  La tuile « Relances » liste celles qui tombent dans les 2 jours.
- **Profils de CV** : chaque candidature et chaque offre porte un `profile`
  (`dev`, `reseau_support`, `technico_commercial`). Le titre / l'accroche / les 7 lignes de compétences
  viennent de `cv-canva/profiles.ts` ; les mots-clés de classement sont dans `profiles.ts`.
- **Veille d'offres** : sources configurables (Démo, Flux RSS, API La bonne alternance), chaque offre est
  classée (profil + score 0-100 + Île-de-France oui/non). « Candidater » crée la candidature pré-remplie.

## Fichiers
| Fichier | Rôle |
|---|---|
| `index.ts` | déclaration du module (tables Dexie, tuiles, page) |
| `types.ts` | Application, JobOffer, JobSource, statuts |
| `profiles.ts` | 3 profils + mots-clés de classement |
| `classify.ts` | profil, score, détection IDF, alternance vs stage |
| `automation.ts` | règles de relance et historique |
| `data.ts` | lecture live (useLiveQuery) et écritures via `src/core/db.ts` |
| `veille/adapters.ts` | adaptateurs de sources ; en ajouter un = un objet `{ label, fields, fetch }` |
| `veille/run.ts` | exécute les sources actives, déduplique (`sourceId:externalId`) et classe |
| `components/` | page Bento, kanban, fiche candidature, veille, tuiles |
| `cv-canva/` | module d'adaptation du CV (fil dédié) |

## Tables (synchronisées via `records`)
- `career_applications` : company, position, url, location, rhythm, profile, status, appliedAt, nextFollowupAt,
  contactName, contactEmail, notes, events[], offerId, cv_design_id, cv_url, cv_plan, cv_status, cv_generated_at
- `career_job_offers` : sourceId, externalId, title, company, url, location, description (texte complet),
  publishedAt, profile, matchedKeywords[], score, inIdf, status (new / saved / ignored / converted)
- `career_job_sources` : name, adapter, config, enabled, lastRunAt, lastError

## Hypothèses (à corriger si besoin)
- Relance à **7 jours** (`FOLLOWUP_DAYS` dans `automation.ts`).
- Score : mot-clé dans le titre = 3 points, dans la description = 1 ; +25 si IDF, +20 si alternance,
  -30 par mot « stage / CDI / senior… » dans le titre.
- API La bonne alternance : chemin `/api/job/v1/search`, auth Bearer, paramètres
  latitude/longitude/radius/romes et champs de réponse **non vérifiés** (la doc Swagger n'était pas lisible
  d'ici). Clé gratuite : https://api.apprentissage.beta.gouv.fr/fr/compte/profil
- CORS : depuis le navigateur, beaucoup d'API et de flux RSS refusent les requêtes. Dans le .exe, la veille
  utilise `httpFetch` de `src/core/platform.ts` s'il existe (plugin http de Tauri, sans CORS).
- La clé d'API d'une source est stockée dans la config de la source, donc synchronisée avec tes données
  (protégée par la RLS Supabase).

## Veille automatique (sans ouvrir l'app)
La fonction Supabase `veille` (`supabase/functions/veille/`) exécute les mêmes adaptateurs côté serveur
(pas de CORS), classe les offres et les écrit dans `records` ; la synchro les amène sur chaque appareil.
Elle est lancée à 7 h, 12 h et 17 h (heure de Paris) par `supabase/cron.sql` (pg_cron + pg_net).
Le bouton « Lancer la veille » l'appelle aussi sur le web ; dans le .exe, la veille tourne en local.
La source « Démo » n'est jamais exécutée par le serveur.

Mise en route (une fois) :
```bash
supabase secrets set VEILLE_CRON_SECRET=$(openssl rand -hex 32)
supabase functions deploy veille --no-verify-jwt
supabase functions deploy offre-lien
# puis SQL Editor : supabase/cron.sql (remplacer <REF-DU-PROJET> et <VEILLE_CRON_SECRET>)
```
Ensuite, dans l'app : Veille d'offres > Sources > ajouter « La bonne alternance » avec ta clé d'API (gratuite)
et/ou des flux RSS d'alertes.

## Onglets de la page Carrière
- **Candidatures** : kanban (+ « Saisie manuelle » pour tout remplir à la main).
- **J'ai trouvé une offre** : colle juste le lien -> la page est lue (JSON-LD JobPosting, sinon Open Graph + texte),
  l'offre est classée et une candidature « À postuler » est créée avec entreprise, poste, lieu. Ensuite, au choix :
  « Générer mon CV adapté » (aperçu -> texte adapté à copier dans une copie du CV modèle Canva)
  et « Message, lettre et contacts ». Bouton « Postuler maintenant » vers l'annonce.
- **Offres trouvées** : résultats de la veille (auto 3 fois par jour + à l'ouverture de l'app si > 4 h).
  Chaque offre : « Postuler ↗ », « Préparer ma candidature » (même bloc CV / message / lettre).
- **Candidature spontanée** : colle le lien de l'entreprise (site, page WTTJ, page LinkedIn) -> fiche entreprise
  (nom, lieu, e-mails visibles), puis CV adapté à l'entreprise, message, lettre et personnes à contacter.

Si un site bloque la lecture (LinkedIn connecté, Cloudflare…), colle le texte à la place.

## Message, lettre et contacts (`cv-canva/kit.ts`, action `kit` de `cv-adapt`)
Réponses prêtes aux questions de l'annonce (« Pourquoi nous ? », fréquent sur Welcome to the Jungle), message court
(≤ 600 car.), lettre de motivation (≤ 2200 car.), personnes à contacter : seulement celles nommées sur la page ;
sinon des rôles à chercher, avec un lien de recherche LinkedIn ouvert dans ton navigateur (aucune collecte
automatique sur LinkedIn, interdite par ses conditions). Rien n'est inventé sur toi ni sur l'entreprise.

## IA (Gemini, offre gratuite)
Le CV adapté, le kit et la préparation d'entretien passent par la fonction `cv-adapt`, qui appelle l'API Gemini
(`gemini-3.5-flash-lite` par défaut). Secret Supabase : `GEMINI_API_KEY` (clé gratuite sur https://aistudio.google.com/apikey),
et `GEMINI_MODEL` (facultatif) pour changer de modèle sans toucher au code.
Si le quota gratuit est dépassé (HTTP 429), l'appli affiche un message clair : réessayer après le délai indiqué,
ou le lendemain vers 9 h (heure de Paris) pour le quota du jour. Avec l'offre gratuite, Google peut utiliser les
requêtes (donc le texte de ton CV et des offres) pour améliorer ses produits.

## CV dans Canva
Pour l'instant, l'appli affiche tout le CV adapté (suggestions marquées « [+ À ajouter si vrai] ») avec un bouton « Copier tout le CV » :
ouvre le CV modèle, Fichier -> Faire une copie, colle les textes, puis exporte le PDF depuis Canva.
La création automatique dans Canva demandera un jeton OAuth du serveur MCP Canva (accès validé par Canva) :
elle viendra plus tard.

Fichiers : `veille/lien.ts` (lecture de page offre / entreprise), `cv.ts` (flux), `components/LinkImport.tsx`,
`Workbench.tsx`, `CvPanel.tsx`, `KitPanel.tsx`.
Les ids d'offres sont des UUID déterministes (`offerId.ts`) : même offre = même id sur le PC, le web et le serveur.

## Aides en plus
- **Correspondance CV** (`match.ts`, local, sans IA) : badge « CV 70 % » sur chaque offre = part des compétences
  demandées présentes dans ton CV ; « manque : … » liste celles à creuser. Sert aussi au tri du « Top 5 du jour ».
- **Relance pré-écrite** (`relance.ts`) : bouton « E-mail » dans la tuile Relances et « Écrire la relance » dans la
  fiche : ouvre ta messagerie avec l'objet et le texte prêts (1re relance à J+7, puis relance suivante). Rien n'est envoyé seul.
- **Top 5 du jour** : tuile d'accueil + e-mail à 7 h (cron « veille-alternance-matin ») si `RESEND_API_KEY` est
  configuré (`supabase secrets set RESEND_API_KEY=... DIGEST_TO=ton@mail`). Sans clé, seule la tuile fonctionne.
- **Préparer l'entretien** (action `entretien` de `cv-adapt`) : pitch « Présentez-vous », 8 à 10 questions probables
  avec réponses tirées de ton CV, questions à poser, notions à réviser.
