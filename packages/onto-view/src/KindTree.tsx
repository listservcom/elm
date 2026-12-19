// The kind tree, for a left rail: the kinds in the perspective picked (canon, ready, emerging, weak,
// rejected), each with its things counted (directly / in all, under it). Picking a kind shows it.
import type { Bucket, KindNode } from "@elm/onto-curate";
import { Chips, Filters, useRemembered } from "@elm/ui";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useData } from "./context";

const PERSPECTIVES: { id: Bucket; label: string }[] = [
  { id: "canon", label: "canon" },
  { id: "ready", label: "ready" },
  { id: "emerging", label: "emerging" },
  { id: "weak", label: "weak" },
  { id: "rejected", label: "rejected" },
];

export function KindTree({ selected, onSelect, name = "kinds" }: { selected?: string | null; onSelect?: (id: string) => void; name?: string }) {
  const [buckets, setBuckets] = useRemembered<Bucket[]>(`${name}:buckets`, ["canon", "ready", "emerging", "weak"]);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const { data } = useData((a) => a.tree(buckets.length ? buckets : ["canon"]), buckets.join(","));
  const byId = useMemo(() => new Map((data ?? []).map((n) => [n.id, n])), [data]);

  const rows: { node: KindNode; depth: number }[] = [];
  const walk = (id: string, depth: number) => {
    const n = byId.get(id);
    if (!n) return;
    rows.push({ node: n, depth });
    if (!closed.has(id)) for (const c of n.children) walk(c, depth + 1);
  };
  walk("thing", 0);

  const toggle = (id: string) =>
    setClosed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="onto-tree">
      <Filters>
        <Chips items={PERSPECTIVES} value={buckets} onChange={setBuckets} />
      </Filters>
      <div role="tree" aria-label="kinds">
        {rows.map(({ node: n, depth }) => (
          <div
            key={n.id}
            role="treeitem"
            aria-selected={n.id === selected}
            aria-expanded={n.children.length ? !closed.has(n.id) : undefined}
            className="onto-trow"
            data-bucket={n.bucket}
            style={{ paddingLeft: `calc(var(--indent-l) + ${depth * 14}px)` }}
            onClick={() => onSelect?.(n.id)}
          >
            <span
              className="onto-twisty"
              onClick={(e) => {
                e.stopPropagation();
                toggle(n.id);
              }}
            >
              {n.children.length > 0 && (closed.has(n.id) ? <ChevronRight size={13} /> : <ChevronDown size={13} />)}
            </span>
            <span className="onto-tdot" data-bucket={n.bucket} />
            <span className="onto-tlabel">{n.label}</span>
            {n.disputed && <span className="onto-disputed" title="disputed" />}
            <span className="onto-tcount">
              {n.direct}/{n.total}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
