import type { Application } from "../types";
import { CvPanel } from "./CvPanel";
import { KitPanel } from "./KitPanel";
import { ExtLink, ProfileBadge } from "./ui";

/** Tout pour candidater depuis une fiche : infos remplies, lien pour postuler, CV adapté, message, lettre, contacts. */
export function Workbench({ app }: { app: Application }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ProfileBadge id={app.profile} />
        <span className="font-medium">{app.position}</span>
        <span className="text-sm text-muted">· {app.company}{app.location ? ` · ${app.location}` : ""}</span>
        {app.url && <ExtLink href={app.url} className="btn-accent ml-auto">{app.kind === "spontanee" ? "Site de l'entreprise ↗" : "Postuler maintenant ↗"}</ExtLink>}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <CvPanel app={app} />
        <KitPanel app={app} />
      </div>
    </div>
  );
}
