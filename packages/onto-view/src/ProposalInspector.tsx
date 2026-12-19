// One proposal, inspected: what it says, its support, its rivals side by side (pick one to accept),
// and every assertion behind it, grouped by who made it, with why.
import type { Evidence, ProposalView } from "@elm/onto-curate";
import { Button } from "@elm/ui";
import { useState } from "react";
import { useData, useOnto } from "./context";
import { describe } from "./describe";
import { BucketMark, SupportLine } from "./marks";

export function ProposalInspector({ id, onSelect }: { id: string; onSelect?: (id: string) => void }) {
  const { api, changed } = useOnto();
  const [error, setError] = useState("");
  // the proposal and its rivals come from the slot; one load gives all of them
  const { data: all } = useData((a) => a.proposals(), "all");
  const { data: evidence } = useData((a) => a.evidence(id), id);
  const p = all?.find((x) => x.id === id);
  if (!p) return null;
  const rivals = (all ?? []).filter((x) => x.slot === p.slot && x.id !== p.id);

  const act = async (proposal: string, action: "accept" | "reject" | "reopen") => {
    setError("");
    try {
      await api.decide(proposal, action);
      changed(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="onto-inspect">
      <section className="onto-sec">
        <div className="onto-says">{describe(p)}</div>
        <SupportLine p={p} />
        <div className="onto-acts">
          <BucketMark bucket={p.bucket} disputed={p.disputed} />
          <span className="onto-spacer" />
          {p.status !== "proposed" && <Button onClick={() => act(p.id, "reopen")}>reopen</Button>}
          {p.status !== "rejected" && <Button onClick={() => act(p.id, "reject")}>reject</Button>}
          {p.status !== "accepted" && (
            <Button primary onClick={() => act(p.id, "accept")}>
              accept
            </Button>
          )}
        </div>
        {error && <div className="onto-error">{error}</div>}
      </section>

      {rivals.length > 0 && (
        <section className="onto-sec">
          <h3 className="onto-h">rivals</h3>
          {[p, ...rivals]
            .sort((x, y) => y.support.for - x.support.for)
            .map((r) => (
              <RivalRow key={r.id} r={r} current={r.id === p.id} onSelect={onSelect} onAccept={() => act(r.id, "accept")} />
            ))}
        </section>
      )}

      <section className="onto-sec">
        <h3 className="onto-h">evidence</h3>
        {groupByActor(evidence ?? []).map(([actor, items]) => (
          <div key={actor} className="onto-ev-group">
            <div className="onto-ev-actor">{actor.replace(/^(player|judge|person):/, "$1 ")}</div>
            {items.map((e) => (
              <div key={e.id} className="onto-ev" data-stance={e.stance}>
                <span className="onto-ev-stance">{e.stance}</span>
                <span className="onto-ev-where">
                  {e.sample} · {e.round}
                </span>
                {e.why && <div className="onto-ev-why">{e.why}</div>}
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

function RivalRow({ r, current, onSelect, onAccept }: { r: ProposalView; current: boolean; onSelect?: (id: string) => void; onAccept: () => void }) {
  return (
    <div className="onto-rival" aria-current={current}>
      <button type="button" className="onto-rival-says" onClick={() => onSelect?.(r.id)}>
        {describe(r)}
      </button>
      <span className="onto-soft">{r.support.for}</span>
      {r.status === "accepted" ? <BucketMark bucket="canon" /> : <Button onClick={onAccept}>pick</Button>}
    </div>
  );
}

function groupByActor(items: Evidence[]): [string, Evidence[]][] {
  const out = new Map<string, Evidence[]>();
  for (const e of items) out.set(e.actor, [...(out.get(e.actor) ?? []), e]);
  return [...out.entries()];
}
