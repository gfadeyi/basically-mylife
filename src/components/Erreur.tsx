import { Component, type ErrorInfo, type ReactNode } from "react";
import { enErreur, journaliser } from "../core/erreurs";

interface Props { zone: string; children: ReactNode; plein?: boolean }

/**
 * Écran d'erreur : si un écran plante, on l'affiche à la place (le reste de l'appli continue) et on journalise.
 * Rien n'est perdu : les données sont dans la base locale, pas dans l'écran.
 * `plein` : version pleine page, pour le tout dernier filet autour de l'appli entière.
 */
export class Erreur extends Component<Props, { erreur: Error | null }> {
  state: { erreur: Error | null } = { erreur: null };
  // toujours un Error : même un `throw undefined` affiche l'écran d'erreur au lieu de remonter l'écran planté
  static getDerivedStateFromError(e: unknown) { return { erreur: enErreur(e) }; }
  componentDidCatch(e: unknown, info: ErrorInfo) {
    journaliser(e, this.props.zone, info.componentStack ?? "");
  }
  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      // dans un <main> : l'écran planté emporte le sien, la page garde ainsi sa zone principale
      <main className="flex-1"><div role="alert" className={`card max-w-xl gap-3 ${this.props.plein ? "m-6 mx-auto" : ""}`}>
        <h2 className="text-base font-semibold">Cet écran a rencontré un problème</h2>
        <p className="text-sm text-muted">Tes données ne sont pas touchées. L'erreur est notée dans le journal (Paramètres → Données), sur cet appareil uniquement.</p>
        <p className="break-words rounded-lg bg-panel-2/70 p-2 font-mono text-xs">{this.state.erreur.message}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-accent" onClick={() => this.setState({ erreur: null })}>Réessayer</button>
          <button className="btn" onClick={() => location.reload()}>Recharger l'appli</button>
          {/* l'adresse change d'abord : l'écran remonté ne repart pas sur la route qui plante */}
          <a className="btn" href="#/" onClick={(ev) => { ev.preventDefault(); location.hash = "#/"; this.setState({ erreur: null }); }}>Retour à l'accueil</a>
        </div>
      </div></main>
    );
  }
}

/** Écran qui plante exprès : seulement en développement, pour tester l'écran d'erreur (#/__plantage). */
export function Plantage(): never { throw new Error("Plantage volontaire (test de l'écran d'erreur)"); }
