// One kind, for a right rail: its label, bucket, parent and level, its counts, and what is proposed
// about it (parents, aliases, making it an attribute), with the node actions. Accept node accepts the
// kind and its path up to canon in one batch.
import type { ProposalView } from "@elm/onto-curate";
import { Button } from "@elm/ui";
import { useState } from "react";
import { useData, useOnto } from "./context";
import { describe } from "./describe";
import { BucketMark } from "./marks";

export function KindCard({ kind, onSelectProposal }: { kind: string; onSelectProposal?: (id: string) => void }) {
  const { api, changed } = useOnto();
  const [error, setError] = useState("");
  const { data } = useData((a) => a.kind(kind), kind);
  if (!data?.node) return null;
  const n = data.node;
  const own = data.proposals.find((p) => p.change === "kind_new" && p.subject === kind);
  const parents = data.proposals.filter((p) => p.change === "kind_is_a" && p.subject === kind);
  const aliases = data.proposals.filter((p) => p.change === "kind_alias" && p.object === kind);
  const splits = data.proposals.filter((p) => p.change === "kind_to_attr" && p.subject === kind);
  const children = data.proposals.filter((p) => p.change === "kind_is_a" && p.object === kind);

  const run = async (go: () => Promise<{ batch?: string | null } | unknown>) => {
    setError("");
    try {
      const r = (await go()) as { batch?: string | null } | undefined;
      changed(r && typeof r === "object" && "batch" in r ? r.batch : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="onto-inspect">
      <section className="onto-sec">
        <div className="onto-says">{n.label}</div>
        {n.gloss && <div className="onto-gloss">{n.gloss}</div>}
        <div className="onto-facts">
          {n.parent && <span>under {n.parent}</span>}
          {n.level && <span>{n.level}</span>}
          <span>
            {n.direct} things here, {n.total} in all
          </span>
        </div>
        <div className="onto-acts">
          <BucketMark bucket={n.bucket} disputed={n.disputed} />
          <span className="onto-spacer" />
          {kind !== "thing" && own && own.status !== "rejected" && <Button onClick={() => run(() => api.decide(own.id, "reject"))}>reject</Button>}
          {kind !== "thing" && n.bucket !== "canon" && (
            <Button primary onClick={() => run(() => api.acceptNode(kind))}>
              accept node
            </Button>
          )}
        </div>
        {error && <div className="onto-error">{error}</div>}
      </section>
      <ProposalList title="parents" items={parents} onSelect={onSelectProposal} decide={(id, a) => run(() => api.decide(id, a))} />
      <ProposalList title="aliases" items={aliases} onSelect={onSelectProposal} decide={(id, a) => run(() => api.decide(id, a))} />
      <ProposalList title="as an attribute" items={splits} onSelect={onSelectProposal} decide={(id, a) => run(() => api.decide(id, a))} />
      <ProposalList title="kinds under it" items={children} onSelect={onSelectProposal} decide={(id, a) => run(() => api.decide(id, a))} />
      {data.rethinks.length > 0 && (
        <section className="onto-sec">
          <h3 className="onto-h">rethinks</h3>
          {data.rethinks.map((r) => (
            <div key={r.id} className="onto-ev" data-stance="against">
              <span className="onto-ev-where">
                {r.actor} · {r.round}
              </span>
              <div className="onto-ev-why">{r.why}</div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function ProposalList({
  title, items, onSelect, decide,
}: {
  title: string;
  items: ProposalView[];
  onSelect?: (id: string) => void;
  decide: (id: string, action: "accept" | "reject") => void;
}) {
  if (!items.length) return null;
  return (
    <section className="onto-sec">
      <h3 className="onto-h">{title}</h3>
      {items.map((p) => (
        <div key={p.id} className="onto-rival">
          <button type="button" className="onto-rival-says" onClick={() => onSelect?.(p.id)}>
            {describe(p)}
          </button>
          <span className="onto-soft">{p.support.for}</span>
          {p.status === "accepted" ? <BucketMark bucket="canon" /> : <Button onClick={() => decide(p.id, "accept")}>accept</Button>}
        </div>
      ))}
    </section>
  );
}
