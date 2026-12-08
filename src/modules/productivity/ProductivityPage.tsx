import type { CSSProperties } from "react";
import { Tile } from "../../components/Tile";
import { productivity } from "./index";
import { Calendrier } from "./ecole/Calendrier";
import { Revisions } from "./ecole/PlanningRevisions";

/** Page Productivité (#/productivity) : les tuiles du module, puis le calendrier de l'école et les révisions. */
export default function ProductivityPage() {
  return (
    <div className="grid grid-flow-dense grid-cols-1 gap-4 md:auto-rows-[minmax(13rem,auto)] md:grid-cols-2 xl:grid-cols-4">
      {/* la tuile « Prochaines échéances » reste sur l'accueil : ici, le calendrier montre déjà tout */}
      {productivity.tiles.filter((t) => t.id !== "echeances").map((t) => (
        <Tile key={t.id} title={t.title} module={productivity.name} accent={productivity.accent} size={t.size}>
          <t.component />
        </Tile>
      ))}
      <section className="card md:col-span-2 xl:col-span-4" style={{ "--accent": productivity.accent } as CSSProperties}>
        <h2 className="mb-4 text-base font-semibold">Devoirs, partiels et rendus</h2>
        <Calendrier />
      </section>
      <section className="card md:col-span-2 xl:col-span-4">
        <h2 className="mb-4 text-base font-semibold">Planning de révisions</h2>
        <Revisions />
      </section>
    </div>
  );
}
