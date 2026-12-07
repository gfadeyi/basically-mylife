import { useEffect } from "react";
import { autoVeille } from "../veille/run";
// Tuiles Bento affichées sur l'accueil du hub.
import { useMemo } from "react";
import { useApplications, useOffers } from "../data";
import { isDue, markFollowedUp, ACTIVE } from "../automation";
import { updateApplication } from "../data";
import { PROFILE_LIST } from "../profiles";
import { STATUSES } from "../types";
import { ProfileBadge, cx, fmtDate } from "./ui";
import { openFollowupEmail } from "../relance";
import { cvMatch } from "../match";

const open = () => { location.hash = "#/career"; };

export function useCareerStats() {
  const apps = useApplications();
  return useMemo(() => {
    const by = Object.fromEntries(STATUSES.map((s) => [s.id, 0])) as Record<string, number>;
    apps.forEach((a) => by[a.status]++);
    const sent = apps.length - by.a_postuler;
    const answered = by.entretien + by.offre + by.refuse;
    return {
      apps, by, total: apps.length, active: apps.filter((a) => ACTIVE.includes(a.status)).length,
      responseRate: sent ? Math.round((answered / sent) * 100) : 0,
      byProfile: PROFILE_LIST.map((p) => ({ p, n: apps.filter((a) => a.profile === p.id).length })),
      due: apps.filter((a) => isDue(a, 2)).sort((a, b) => (a.nextFollowupAt ?? "").localeCompare(b.nextFollowupAt ?? "")),
    };
  }, [apps]);
}

export function StatsTile() {
  const s = useCareerStats();
  return (
    <button onClick={open} className="flex h-full w-full flex-wrap content-center items-center justify-between gap-x-6 gap-y-4 text-left">
      <p className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums">{s.active}</span>
        <span className="text-sm text-muted">candidatures en cours</span>
      </p>
      <div className="flex gap-6">
        <Stat n={s.total} label="au total" />
        <Stat n={s.by.entretien} label="entretiens" />
        <Stat n={`${s.responseRate} %`} label="de réponses" />
      </div>
    </button>
  );
}

const Stat = ({ n, label }: { n: number | string; label: string }) => (
  <p className="flex flex-col">
    <span className="text-xl font-semibold tabular-nums">{n}</span>
    <span className="text-xs text-muted">{label}</span>
  </p>
);

export function FollowupsTile() {
  const { due } = useCareerStats();
  return (
    <div className="flex h-full flex-col">
      {due.length === 0 ? <p className="m-auto text-sm text-muted">Rien à relancer.</p> : (
        <ul className="max-h-60 divide-y divide-line overflow-y-auto">
          {due.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.company}</p>
                <p className={cx("truncate text-xs", isDue(a) ? "text-amber" : "text-muted")}>{fmtDate(a.nextFollowupAt)} · {a.position}</p>
              </div>
              <button onClick={() => openFollowupEmail(a)} title="Ouvre un e-mail de relance pré-écrit" className="btn btn-sm">E-mail</button>
              <button onClick={() => updateApplication(a.id, markFollowedUp(a))} className="btn btn-sm">Fait</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OffersTile() {
  useEffect(() => { void autoVeille(); }, []);
  const offers = useOffers();
  // Top du jour : pertinence (profil, IDF, alternance) + correspondance avec ton CV, offres des dernières 24 h d'abord.
  const day = Date.now() - 24 * 3600_000;
  const rank = (o: (typeof offers)[number]) => o.score + (cvMatch(o).score ?? 50) + (Date.parse(o.fetchedAt) > day ? 40 : 0);
  const fresh = offers.filter((o) => o.status === "new" && o.inIdf && o.score > 0).sort((a, b) => rank(b) - rank(a));
  return (
    <button onClick={open} className="flex h-full w-full flex-col text-left">
      <p className="mb-3 text-sm text-muted">{fresh.length} nouvelle(s) en Île-de-France, les 5 meilleures :</p>
      <ul className="space-y-2 overflow-hidden">
        {fresh.slice(0, 5).map((o) => (
          <li key={o.id} className="flex items-center gap-3 text-sm">
            <span className="w-7 shrink-0 text-right font-semibold tabular-nums text-[var(--accent)]">{o.score}</span>
            <span className="truncate">{o.title}</span>
            <span className="ml-auto shrink-0"><ProfileBadge id={o.profile} /></span>
          </li>
        ))}
        {fresh.length === 0 && <li className="text-sm text-muted">Lance la veille depuis le module Carrière.</li>}
      </ul>
    </button>
  );
}
