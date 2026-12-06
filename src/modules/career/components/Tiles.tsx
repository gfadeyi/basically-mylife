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
    <button onClick={open} className="flex h-full w-full flex-col text-left">
      <p className="text-4xl font-semibold text-text">{s.active}<span className="ml-2 text-sm font-normal text-muted">en cours</span></p>
      <div className="mt-auto grid grid-cols-3 gap-2 pt-4 text-center">
        <Stat n={s.total} label="total" />
        <Stat n={s.by.entretien} label="entretiens" tone="text-violet" />
        <Stat n={`${s.responseRate}%`} label="réponses" tone="text-lime" />
      </div>
    </button>
  );
}

const Stat = ({ n, label, tone = "text-text" }: { n: number | string; label: string; tone?: string }) => (
  <div className="rounded-xl bg-white/5 py-2">
    <p className={cx("text-lg font-semibold", tone)}>{n}</p>
    <p className="text-[10px] text-muted">{label}</p>
  </div>
);

export function FollowupsTile() {
  const { due } = useCareerStats();
  return (
    <div className="flex h-full flex-col">
      {due.length === 0 ? <p className="m-auto text-sm text-muted">Rien à relancer 🎉</p> : (
        <ul className="space-y-2 overflow-y-auto">
          {due.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-text">{a.company}</p>
                <p className={cx("text-[11px]", isDue(a) ? "text-[#f5c45e]" : "text-muted")}>{fmtDate(a.nextFollowupAt)} · {a.position}</p>
              </div>
              <button onClick={() => openFollowupEmail(a)} title="Ouvre un e-mail de relance pré-écrit"
                className="rounded-lg bg-white/5 px-2 py-1 text-[11px] text-text hover:bg-white/10">E-mail</button>
              <button onClick={() => updateApplication(a.id, markFollowedUp(a))}
                className="rounded-lg bg-[#f5c45e]/15 px-2 py-1 text-[11px] text-[#f5c45e] hover:bg-[#f5c45e]/25">Fait</button>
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
      <p className="mb-3 text-xs text-muted">Top 5 du jour · {fresh.length} nouvelle(s) en Île-de-France</p>
      <ul className="space-y-1.5 overflow-hidden">
        {fresh.slice(0, 5).map((o) => (
          <li key={o.id} className="flex items-center gap-2 text-sm">
            <span className="w-8 shrink-0 text-xs font-semibold text-lime">{o.score}</span>
            <span className="truncate text-text">{o.title}</span>
            <span className="ml-auto shrink-0"><ProfileBadge id={o.profile} /></span>
          </li>
        ))}
        {fresh.length === 0 && <li className="text-sm text-muted">Lance la veille depuis le module Carrière.</li>}
      </ul>
    </button>
  );
}
