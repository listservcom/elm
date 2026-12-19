// Small marks shared by the views: a proposal's bucket, and its support in one line.
import type { Bucket, ProposalView } from "@elm/onto-curate";

export function BucketMark({ bucket, disputed }: { bucket: Bucket; disputed?: boolean }) {
  return (
    <span className="onto-bucket" data-bucket={bucket}>
      {disputed && <span className="onto-disputed" title="disputed" aria-label="disputed" />}
      {bucket}
    </span>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "3 players · 2 rounds · judge +4 −1 · vs protein food 30%" */
export function SupportLine({ p }: { p: ProposalView }) {
  const s = p.support;
  const top = p.rivals[0];
  const parts = [plural(s.players, "player"), plural(s.rounds, "round"), plural(s.samples, "sample")];
  return (
    <div className="onto-support">
      {parts.join(" · ")}
      {(s.judgeFor > 0 || s.judgeAgainst > 0) && (
        <span className="onto-judge">
          {" · judge "}
          <span className="onto-for">+{s.judgeFor}</span> <span className="onto-against">−{s.judgeAgainst}</span>
        </span>
      )}
      {top && top.for > 0 && (
        <span>
          {" · vs "}
          {top.object ?? top.id} {Math.round(p.rivalShare * 100)}%
        </span>
      )}
    </div>
  );
}
