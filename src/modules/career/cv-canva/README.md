# Module CV : un CV adapté par offre

Part du CV Canva **« CV Technicien Support IT - version ATS 1 page (nov. 2026) »** (`DAHbCXog27Y`).
L'original n'est jamais modifié : chaque offre produit un texte adapté à coller dans une **copie** (`CV <Entreprise> - <Poste> (<date>)`).

## Flux

1. **Offre** (table Dexie `career_job_offers`, champ `description`) → bouton « Adapter mon CV » sur la candidature.
2. **Plan** : l'app appelle la fonction Supabase `cv-adapt` avec `{ action: "plan", offre, categorie? }`.
   Gemini choisit le profil (`dev` | `reseau_support` | `technico_commercial`, ou celui imposé par le tracker),
   puis ajuste le **titre**, l'**accroche** et les **7 lignes de compétences** au vocabulaire de l'offre.
   Le plan est stocké dans `career_applications.cv_plan`, `cv_status = "apercu_pret"`.
3. **Aperçu** : `apercu(plan)` montre avant/après, mots-clés couverts/absents et les mots à vérifier.
4. **Texte à copier** (`cvComplet`) : tout le CV dans l'ordre du modèle (titre, profil, compétences adaptés ; expériences, projets, formation, centres d'intérêt recopiés tels quels), plus les suggestions de l'IA marquées « [+ À ajouter si vrai] » et « (à vérifier : absent de ton CV) ». À coller dans une copie du CV modèle (Fichier → Faire une copie).
   La création automatique dans Canva (copie + remplacements + PDF) viendra plus tard.

## Garde-fous

- Le modèle ne peut citer que ce qui est dans `master.ts` (textes du CV) et `FACTS` (expériences, projets, formation).
  Un mot-clé de l'offre que tu n'as pas part dans « absents », jamais dans le CV.
- Contrôles locaux : titre ≤ 130 car., accroche ≤ 480, 7 lignes de compétences ≤ 115 car. (une seule jusqu à 130). Le CV Canva est en positions fixes : une ligne de plus chevauche la section suivante (constaté au test). Une correction automatique est demandée au modèle si besoin.
- Les mots repris de l'offre ou les noms de technos absents du CV sont listés « à vérifier ».
- Le plan garde aussi les remplacements `find` / `replace` (marqueurs `⟦CVn⟧` pour les lignes déplacées), prêts pour la future création dans Canva.

## Fichiers

| Fichier | Rôle | Où il tourne |
|---|---|---|
| `master.ts` | Textes exacts du CV Canva, toutes sections (nom compris, sans téléphone, e-mail ni adresse : le fichier part dans le site public) | app + serveur |
| `profiles.ts` | Les 3 profils (`PROFILS`, indexé par id) | app + serveur |
| `apercu.ts` | Aperçu Markdown d'un plan | app |
| `plan.ts` | Appel à Gemini (sortie JSON structurée) + contrôles | serveur |
| `kit.ts` | Message, lettre, contacts, préparation d'entretien | serveur |
| `gemini.ts` | Appel HTTP à l'API Gemini, validation zod, quota (429) | serveur |
| `index.ts` / `server.ts` | Entrées app (sans secret) / serveur | |
| `supabase/functions/cv-adapt/` | Fonction Edge (Deno) qui expose `plan`, `kit` et `entretien` | Supabase |

## Mise en route

```bash
supabase secrets set GEMINI_API_KEY=...        # clé gratuite : https://aistudio.google.com/apikey
supabase functions deploy cv-adapt
# test hors app (ne touche pas à Canva) :
GEMINI_API_KEY=... npx tsx scripts/cv-adapt.ts exemples/cv-canva/offre-technico-commerciale.txt
# vérification de gemini.ts sans réseau :
node --experimental-strip-types scripts/check-gemini.ts
```

Côté app :
```ts
const { data: plan } = await supabase.functions.invoke("cv-adapt", { body: { action: "plan", offre, categorie } });
```

## Hypothèses à vérifier

- Modèle : `gemini-3.5-flash-lite` par défaut ; secret `GEMINI_MODEL` pour en changer si Google le retire de l'offre gratuite.
- Création dans Canva (plus tard) : serveur MCP Canva (`https://mcp.canva.com/mcp`), jeton OAuth par utilisateur, accès validé par Canva.
- La CLI Supabase embarque l'import relatif `../../../src/modules/career/cv-canva/` ; sinon, déplacer le dossier dans `supabase/functions/_shared/`.
- Si tu modifies le CV modèle dans Canva, mets `master.ts` à jour : sinon les remplacements ne trouveront plus le texte.
