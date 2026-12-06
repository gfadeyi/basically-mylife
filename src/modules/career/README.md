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

## Étape suivante prévue
Veille **automatique** sans ouvrir l'app : une fonction Edge Supabase planifiée (cron) qui exécute les mêmes
adaptateurs et écrit les offres dans `records` (table `career_job_offers`).
