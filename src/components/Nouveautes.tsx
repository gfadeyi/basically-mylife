import { useEffect } from "react";

/** Journal des nouveautés, du plus récent au plus ancien. Ajouter une entrée en tête à chaque version visible. */
export const NOUVEAUTES: { id: string; date: string; titre: string; points: string[] }[] = [
  {
    id: "2026-12-import-cv", date: "2026-12-08", titre: "Mon CV : import depuis PDF, Word ou texte",
    points: [
      "Carrière → Mon CV : importe ton CV en PDF, DOCX, Markdown, TXT ou JSON, dépose-le sur la page ou colle son texte.",
      "Le texte est rangé en champs par l'IA (ou par les titres du CV sans IA). Ce qui n'est pas dans ton CV est retiré : rien n'est inventé.",
      "Tu relis un aperçu avant d'enregistrer, avec les champs vides ou douteux signalés. L'ancien CV est sauvegardé et restaurable.",
    ],
  },
  {
    id: "2026-12-parametres", date: "2026-12-08", titre: "Page Paramètres",
    points: [
      "Tout se règle au même endroit : engrenage en haut, Ctrl + , ou « paramètres » dans la recherche.",
      "Application : version installée, « Rechercher une mise à jour », installation avec barre de progression. L'appli PC vérifie aussi quand tu reviens dessus, plus seulement au démarrage.",
      "Apparence : densité compacte, taille du texte, réduire les animations. Modules : ordre des modules et des tuiles de l'accueil.",
      "Notifications : relances et séance du jour (au choix), heure des rappels ; sur PC, fermer la fenêtre peut quitter l'appli.",
      "Clés : clé PRIM de cet appareil (jamais affichée) et état de Gemini sur le serveur.",
    ],
  },
  {
    id: "2026-12-serveur", date: "2026-12-08", titre: "Sauvegardes du serveur",
    points: [
      "Chaque nuit, le serveur garde une copie de ton compte (7 jours) : Données → Sauvegardes du serveur.",
      "Ce que tu récupères d'une sauvegarde ou d'un fichier part maintenant aussi vers tes autres appareils.",
    ],
  },
  {
    id: "2026-12-chargement", date: "2026-12-08", titre: "Ouverture plus rapide",
    points: ["Les pages des modules se chargent après l'accueil, en arrière-plan : l'appli s'ouvre plus vite et reste utilisable hors ligne."],
  },
  {
    id: "2026-12-erreurs", date: "2026-12-08", titre: "Écran d'erreur et journal",
    points: ["Si un écran plante, un message s'affiche à sa place (le reste de l'appli continue) et l'erreur est notée dans Données → Journal des erreurs, sur cet appareil uniquement."],
  },
  {
    id: "2026-12-defis", date: "2026-12-08", titre: "Défis entre amis",
    points: ["Page Amis : lance un défi de la semaine (séances, étude, tâches ou habitudes) avec tes amis et suivez votre progression."],
  },
  {
    id: "2026-12-amis", date: "2026-12-08", titre: "Amis et classement de la semaine",
    points: [
      "Page Amis (recherche « amis ») : échange ton code ami, accepte les demandes.",
      "Si tu l'actives, tes amis voient 4 totaux de ta semaine (séances, étude, tâches, habitudes) et un classement. Rien d'autre n'est partagé.",
    ],
  },
  {
    id: "2026-12-admin", date: "2026-12-08", titre: "Administration des invitations",
    points: ["Propriétaire : Mon profil → Administration pour créer, copier ou retirer un code d'invitation et voir les comptes."],
  },
  {
    id: "2026-12-moncv", date: "2026-12-08", titre: "Mon CV : un CV modèle par compte",
    points: [
      "Carrière → Mon CV : saisis ou importe ton CV modèle. L'IA s'appuie uniquement dessus pour le CV adapté, le kit et l'entretien.",
      "Export et import en fichier .json ; le score « CV » des offres se calcule sur ton CV.",
    ],
  },
  {
    id: "2026-12-profil", date: "2026-12-08", titre: "Mon profil et modules au choix",
    points: [
      "Nouvelle page Mon profil (depuis Réglages ou la recherche) : prénom, nom visible des autres, compte.",
      "Choisis les modules affichés : un module retiré disparaît partout, ses données restent.",
    ],
  },
  {
    id: "2026-12-comptes", date: "2026-12-08", titre: "Comptes sur invitation",
    points: [
      "On peut créer un compte avec un code d'invitation (Cloud > « J'ai un code d'invitation »).",
      "Chaque compte a ses données, invisibles des autres ; sur un appareil partagé, changer de compte met les données de l'ancien de côté.",
      "Un écran de bienvenue accueille les nouveaux venus.",
    ],
  },
  {
    id: "2026-12-notifications", date: "2026-12-08", titre: "Résumé du jour",
    points: [
      "Réglages > Notifications : un résumé chaque jour à l'heure choisie (tâches, habitudes, échéances).",
      "Sur l'appli PC, les rappels deviennent de vraies notifications Windows.",
    ],
  },
  {
    id: "2026-12-bureau", date: "2026-12-08", titre: "Appli PC : barre système et raccourci",
    points: [
      "L'appli PC a son icône dans la barre système ; fermer la fenêtre l'y range, « Quitter » la ferme.",
      "Win + Alt + J, depuis n'importe quelle appli : ouvre la recherche.",
      "Réglages : « Lancer avec Windows », discrètement dans la barre système.",
    ],
  },
  {
    id: "2026-12-infos", date: "2026-12-08", titre: "Météo et prochains passages",
    points: [
      "Tuile Météo : ta ville, maintenant et sur 5 jours (Open-Meteo, sans compte).",
      "Tuile Prochains passages : ton arrêt en Île-de-France, avec ta clé PRIM gardée sur l'appareil.",
      "Les deux tuiles sont aussi sur la page Aujourd'hui.",
    ],
  },
  {
    id: "2026-12-donnees", date: "2026-12-08", titre: "Tes données à l'abri",
    points: [
      "Corbeille : tout ce que tu supprimes se restaure pendant 30 jours (Réglages → Données).",
      "Une sauvegarde automatique chaque jour sur l'appareil, les 7 dernières gardées.",
      "Export et import de toutes tes données, et un bandeau clair quand tu es hors ligne.",
    ],
  },
  {
    id: "2026-12-productivite", date: "2026-12-08", titre: "Productivité : une vraie page",
    points: [
      "Tâches avec priorités et répétitions (chaque jour, certains jours, chaque mois…), vues par jour, semaine et retard.",
      "Notes en Markdown rangées en dossiers, avec aperçu et recherche.",
      "Habitudes avec séries, journal avec humeur, objectifs de l'année et revue de la semaine.",
      "Mode focus : une seule tâche à l'écran et un minuteur (palette Ctrl + K → « Mode focus »).",
      "Budget : dépenses et revenus du mois, plafonds par catégorie, historique sur 6 mois, export CSV.",
    ],
  },
  {
    id: "2026-12-hub-nav", date: "2026-12-08", titre: "Palette de commandes et raccourcis",
    points: ["Ctrl + K (ou /) pour aller n'importe où ou ajouter une tâche sans quitter le clavier.", "« g » puis une lettre pour changer de page, « ? » pour la liste des raccourcis.", "Cette page Nouveautés."],
  },
  {
    id: "2026-12-hub", date: "2026-12-08", titre: "Accueil à ta main et thème clair",
    points: ["Réglages : prénom, thème clair ou sombre, couleur de chaque module, animations.", "Tuiles à déplacer, agrandir ou masquer (« Personnaliser »).", "Page Aujourd'hui et barre de navigation en bas sur téléphone."],
  },
  {
    id: "2026-12-carriere", date: "2026-12-08", titre: "Carrière : suivi complet",
    points: ["Statistiques, entonnoir et objectif de la semaine.", "Contacts, fiches entreprise, écoles et dates limites, modèles de lettres et relances.", "Entretiens : méthode STAR, prompt à copier, débrief. Parcours : frise, compétences, portfolio."],
  },
  {
    id: "2026-12-ecole", date: "2026-12-08", titre: "École : tout au même endroit",
    points: ["Devoirs en Kanban, examens avec révisions espacées, notes et moyennes.", "Emploi du temps (.ics), rythme d'alternance, absences, projets de groupe.", "Pomodoro par matière, fiches avec quiz, notes de cours en Markdown."],
  },
  {
    id: "2026-12-sport", date: "2026-12-07", titre: "Sport : programme et progression",
    points: ["Programme importé ou créé, séance en direct avec charges calculées.", "Progression, carte du corps, mesures, nutrition et cardio."],
  },
];

export const DERNIERE = NOUVEAUTES[0].id;
const KEY = "bml:nouveautes-vues";
// stockage bloqué (navigation privée stricte) : on considère tout vu plutôt que de planter
export const nonVues = () => { try { return localStorage.getItem(KEY) !== DERNIERE; } catch { return false; } };

/** Page Nouveautés (#/nouveautes). L'ouvrir marque tout comme vu sur cet appareil. */
export function Nouveautes({ onSeen }: { onSeen: () => void }) {
  useEffect(() => { try { localStorage.setItem(KEY, DERNIERE); } catch { /* rien à retenir */ } onSeen(); }, [onSeen]);
  return (
    <section className="card mx-auto w-full max-w-2xl gap-6" aria-label="Nouveautés">
      <h2 className="text-xl font-semibold">Nouveautés</h2>
      <ol className="flex flex-col gap-6">
        {NOUVEAUTES.map((n) => (
          <li key={n.id} className="flex flex-col gap-2">
            <p className="text-xs text-muted">{new Date(`${n.date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</p>
            <h3 className="font-semibold">{n.titre}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{n.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
