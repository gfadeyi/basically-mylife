# Module CV Canva : un CV adapté par offre

Part du CV Canva **« CV Technicien Support IT - version ATS 1 page (nov. 2026) »** (`DAHbCXog27Y`).
L'original n'est jamais modifié : chaque offre produit une **copie** renommée `CV <Entreprise> - <Poste> (<date>)`.

## Flux

1. **Offre** (table Dexie `career_job_offers`, champ `description`) → bouton « Adapter mon CV » sur la candidature.
2. **Plan** : l'app appelle la fonction Supabase `cv-adapt` avec `{ action: "plan", offre, categorie? }`.
   Le modèle choisit le profil (`dev` | `reseau_support` | `technico_commercial`, ou celui imposé par le tracker),
   puis ajuste le **titre**, l'**accroche** et les **7 lignes de compétences** au vocabulaire de l'offre.
   Le plan est stocké dans `career_applications.cv_plan`, `cv_status = "apercu_pret"`.
3. **Aperçu** : `apercu(plan)` montre avant/après, mots-clés couverts/absents et les mots à vérifier.
   Rien n'est encore fait dans Canva.
4. **Validation** par toi → `{ action: "appliquer", plan, enregistrer: true }` : copie du CV modèle,
   remplacements dans la copie, enregistrement. `cv_design_id`, `cv_url` et `cv_status = "cree"` sont mis à jour.

## Garde-fous

- Le modèle ne peut citer que ce qui est dans `master.ts` (textes du CV) et `FACTS` (expériences, projets, formation).
  Un mot-clé de l'offre que tu n'as pas part dans « absents », jamais dans le CV.
- Contrôles locaux : titre ≤ 130 car., accroche ≤ 480, 7 lignes de compétences ≤ 115 car. (une seule jusqu à 130). Le CV Canva est en positions fixes : une ligne de plus chevauche la section suivante (constaté au test). Une correction automatique est demandée au modèle si besoin ; à l application, tout chevauchement annule l enregistrement.
- Les mots repris de l'offre ou les noms de technos absents du CV sont listés « à vérifier ».
- Lignes de compétences déplacées : remplacement en deux temps via des marqueurs `⟦CVn⟧` pour éviter les doublons.

## Fichiers

| Fichier | Rôle | Où il tourne |
|---|---|---|
| `master.ts` | Textes exacts du CV Canva + faits vérifiables | app + serveur |
| `profiles.ts` | Les 3 profils (`PROFILS`, indexé par id) | app + serveur |
| `apercu.ts` | Aperçu Markdown d'un plan | app |
| `plan.ts` | Appel au modèle (sortie structurée) + contrôles | serveur |
| `apply.ts` | Copie + édition Canva via le connecteur MCP Canva | serveur |
| `index.ts` / `server.ts` | Entrées app (sans secret) / serveur | |
| `supabase/functions/cv-adapt/` | Fonction Edge (Deno) qui expose `plan` et `appliquer` | Supabase |

## Mise en route

```bash
npm i @anthropic-ai/sdk zod
supabase secrets set ANTHROPIC_API_KEY=... CANVA_MCP_TOKEN=...
supabase functions deploy cv-adapt
# test hors app (ne touche pas à Canva) :
ANTHROPIC_API_KEY=... npx tsx scripts/cv-adapt.ts exemples/cv-canva/offre-technico-commerciale.txt
```

Côté app :
```ts
const { data: plan } = await supabase.functions.invoke("cv-adapt", { body: { action: "plan", offre, categorie } });
```

## Hypothèses à vérifier

- URL du serveur MCP Canva : `https://mcp.canva.com/mcp` (modifiable via le secret `CANVA_MCP_URL`).
- `CANVA_MCP_TOKEN` : jeton OAuth Canva obtenu une fois et gardé côté Supabase (jamais dans l'app Tauri). Le flux OAuth n'est pas encore codé.
- La CLI Supabase embarque l'import relatif `../../../src/modules/career/cv-canva/` ; sinon, déplacer le dossier dans `supabase/functions/_shared/`.
- Testé le 06/12/2026 sur une copie (offre fictive NeoParc) : remplacements, marqueurs et mise en forme OK.
- Si tu modifies le CV modèle dans Canva, mets `master.ts` à jour : sinon les remplacements ne trouveront plus le texte.
