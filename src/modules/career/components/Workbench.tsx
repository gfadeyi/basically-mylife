import type { Application } from "../types";
import { useOffer } from "../data";
import { CvPanel } from "./CvPanel";
import { InterviewPanel } from "./InterviewPanel";
import { KitPanel } from "./KitPanel";
import { MatchBadge } from "./MatchBadge";
import { ExtLink, ProfileBadge } from "./ui";

/** Tout pour candidater depuis une fiche : infos remplies, lien pour postuler, CV adapté, message, lettre, contacts, entretien. */
export function Workbench({ app }: { app: Application }) {
  const offer = useOffer(app.offerId);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ProfileBadge id={app.profile} />
        <span className="font-medium">{app.position}</span>
        <span className="text-sm text-muted">· {app.company}{app.location ? ` · ${app.location}` : ""}</span>
        {app.url && <ExtLink href={app.url} className="btn-accent ml-auto">{app.kind === "spontanee" ? "Site de l'entreprise ↗" : "Postuler maintenant ↗"}</ExtLink>}
      </div>
      {offer && app.kind !== "spontanee" && <MatchBadge title={offer.title} description={offer.description} detail />}
      <div className="grid gap-3 lg:grid-cols-2">
        <CvPanel app={app} />
        <KitPanel app={app} />
      </div>
      <InterviewPanel app={app} />
    </div>
  );
}
