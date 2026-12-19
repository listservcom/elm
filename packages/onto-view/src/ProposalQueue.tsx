// The queue: one row per proposal, filtered by kind of change and by bucket, with support, the
// strongest rival and the judge's word at a glance. Accept or reject a row, check several and decide
// them as one batch, or accept every ready row at once. Keys: j and k move, a accepts, r rejects,
// x checks, u undoes the last batch.
import type { Bucket, ProposalView } from "@elm/onto-curate";
import { Button, Chips, IconButton, SubBar, useRemembered } from "@elm/ui";
import { Check, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useData, useOnto } from "./context";
import { CHANGES, describe } from "./describe";
import { BucketMark, SupportLine } from "./marks";

const BUCKET_CHOICES: { id: Bucket | "disputed"; label: string }[] = [
  { id: "ready", label: "ready" },
  { id: "emerging", label: "emerging" },
  { id: "weak", label: "weak" },
  { id: "disputed", label: "disputed" },
  { id: "canon", label: "canon" },
  { id: "rejected", label: "rejected" },
];

export interface ProposalQueueProps {
  /** only proposals with evidence from this round */
  round?: string;
  /** only proposals about this kind or thing */
  about?: string;
  selected?: string | null;
  onSelect?: (id: string) => void;
  /** where the filters are remembered */
  name?: string;
}

export function ProposalQueue({ round, about, selected, onSelect, name = "queue" }: ProposalQueueProps) {
  const { api, changed, lastBatch } = useOnto();
  const [changes, setChanges] = useRemembered<string[]>(`${name}:changes`, ["kinds", "links", "aliases", "splits", "things"]);
  const [buckets, setBuckets] = useRemembered<string[]>(`${name}:buckets`, ["ready", "emerging", "weak", "disputed"]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);

  const { data } = useData((a) => a.proposals({ round, about }), `${round}|${about}`);
  const rows = useMemo(() => {
    const allowed = new Set(CHANGES.filter((c) => changes.includes(c.id)).flatMap((c) => c.changes));
    return (data ?? [])
      .filter((p) => p.id !== "kind:thing")
      .filter((p) => allowed.has(p.change))
      .filter((p) => buckets.includes(p.bucket) || (buckets.includes("disputed") && p.disputed));
  }, [data, changes, buckets]);
  const ready = rows.filter((p) => p.bucket === "ready");

  const act = async (run: () => Promise<{ batch?: string | null } | unknown>) => {
    setError("");
    try {
      const result = (await run()) as { batch?: string | null } | undefined;
      setChecked(new Set());
      changed(result && typeof result === "object" && "batch" in result ? result.batch : undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const decideOne = (p: ProposalView, action: "accept" | "reject") => act(() => api.decide(p.id, action));
  const decideChecked = (action: "accept" | "reject") => act(() => api.decideMany([...checked], action));

  // keys work while the queue has focus
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const at = rows.findIndex((p) => p.id === selected);
      const current = rows[at];
      if (e.key === "j" || e.key === "ArrowDown") onSelect?.(rows[Math.min(at + 1, rows.length - 1)]?.id ?? "");
      else if (e.key === "k" || e.key === "ArrowUp") onSelect?.(rows[Math.max(at - 1, 0)]?.id ?? "");
      else if (e.key === "a" && current) void decideOne(current, "accept");
      else if (e.key === "r" && current) void decideOne(current, "reject");
      else if (e.key === "x" && current) toggle(current.id);
      else if (e.key === "u" && lastBatch) void act(() => api.undo(lastBatch));
      else return;
      e.preventDefault();
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  });

  const toggle = (id: string) =>
    setChecked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="onto-queue">
      <SubBar>
        <Chips items={CHANGES} value={changes} onChange={setChanges} />
      </SubBar>
      <SubBar>
        <Chips items={BUCKET_CHOICES} value={buckets} onChange={setBuckets} />
        <span className="onto-spacer" />
        {checked.size > 0 ? (
          <>
            <span className="onto-soft">{checked.size} checked</span>
            <Button onClick={() => decideChecked("reject")}>reject</Button>
            <Button primary onClick={() => decideChecked("accept")}>accept</Button>
          </>
        ) : (
          <>
            {lastBatch && <Button onClick={() => act(() => api.undo(lastBatch))}>undo</Button>}
            {ready.length > 0 && (
              <Button primary onClick={() => act(() => api.decideMany(ready.map((p) => p.id), "accept", "accept all ready"))}>
                accept all ready ({ready.length})
              </Button>
            )}
          </>
        )}
      </SubBar>
      {error && <div className="onto-error">{error}</div>}
      <div className="onto-rows" ref={list} tabIndex={0} role="listbox" aria-label="proposals">
        {rows.map((p) => (
          <div
            key={p.id}
            className="onto-prow"
            role="option"
            aria-selected={p.id === selected}
            onClick={() => onSelect?.(p.id)}
          >
            <input
              type="checkbox"
              aria-label="check"
              checked={checked.has(p.id)}
              onChange={() => toggle(p.id)}
              onClick={(e) => e.stopPropagation()}
            />
            <div className="onto-prow-main">
              <div className="onto-prow-says">{describe(p)}</div>
              <SupportLine p={p} />
            </div>
            <BucketMark bucket={p.bucket} disputed={p.disputed} />
            <span className="onto-prow-acts" onClick={(e) => e.stopPropagation()}>
              <IconButton icon={X} size="m" label="reject" onClick={() => decideOne(p, "reject")} />
              <IconButton icon={Check} size="m" label="accept" onClick={() => decideOne(p, "accept")} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
