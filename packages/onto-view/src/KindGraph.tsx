// A kind's subtree as a drawing, left to right: each kind under its leading parent, the line's weight
// its support, and the parents also proposed for a kind as dashed lines, so a disputed placement shows
// at a glance. The path from thing down to the kind runs along the top; any kind is a click away.
import type { Bucket, KindNode, ProposalView } from "@elm/onto-curate";
import { Chips, Filters, SubBar, useRemembered } from "@elm/ui";
import { useMemo } from "react";
import { useData } from "./context";

const COL = 190;
const ROW = 28;
const PAD = 16;

const BUCKETS: { id: Bucket; label: string }[] = [
  { id: "canon", label: "canon" },
  { id: "ready", label: "ready" },
  { id: "emerging", label: "emerging" },
  { id: "weak", label: "weak" },
];

interface Placed {
  node: KindNode;
  x: number;
  y: number;
}

export function KindGraph({ kind, onSelect }: { kind: string; onSelect?: (id: string) => void }) {
  const [buckets, setBuckets] = useRemembered<Bucket[]>("graph:buckets", ["canon", "ready", "emerging", "weak"]);
  const { data: nodes } = useData((a) => a.tree(buckets.length ? buckets : ["canon"]), buckets.join(","));
  const { data: links } = useData((a) => a.proposals({ change: ["kind_is_a"] }), "links");

  const layout = useMemo(() => {
    if (!nodes) return null;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const top = byId.get(kind);
    if (!top) return null;
    // a tidy tree: leaves take one row each, a parent sits in the middle of its children
    const placed = new Map<string, Placed>();
    let row = 0;
    const place = (n: KindNode, depth: number): number => {
      const kids = n.children.map((c) => byId.get(c)).filter((c): c is KindNode => !!c);
      const y = kids.length ? kids.map((k) => place(k, depth + 1)).reduce((a, b, _, all) => a + b / all.length, 0) : row++ * ROW;
      placed.set(n.id, { node: n, x: depth * COL, y });
      return y;
    };
    place(top, 0);
    const path: string[] = [];
    for (let at: KindNode | undefined = byId.get(top.parent ?? ""); at; at = at.parent ? byId.get(at.parent) : undefined) path.unshift(at.id);
    return { placed, path, rows: row, depth: Math.max(...[...placed.values()].map((p) => p.x)) / COL };
  }, [nodes, kind]);

  if (!layout) return null;
  const { placed, path } = layout;
  const support = new Map((links ?? []).map((l) => [l.id, l]));
  // room on the left for the arcs of rival parents
  const width = (layout.depth + 1) * COL + PAD * 2 + 140;
  const height = Math.max(layout.rows, 1) * ROW + PAD * 2;

  // the leading link of each placed kind, and the other parents proposed for it within the drawing
  const edges: { from: Placed; to: Placed; link?: ProposalView; rival: boolean }[] = [];
  for (const p of placed.values()) {
    const parent = p.node.parent ? placed.get(p.node.parent) : undefined;
    if (parent && p.node.id !== kind) edges.push({ from: parent, to: p, link: support.get(`kind_is_a:${p.node.id}>${parent.node.id}`), rival: false });
  }
  for (const l of links ?? []) {
    if (l.status === "rejected" || !l.object) continue;
    const child = placed.get(l.subject);
    const parent = placed.get(l.object);
    if (!child || !parent || child.node.parent === l.object || l.subject === kind) continue;
    edges.push({ from: parent, to: child, link: l, rival: true });
  }

  return (
    <div className="onto-graph">
      <SubBar>
        <div className="onto-crumbs">
          {path.map((id) => (
            <button key={id} type="button" className="onto-link" onClick={() => onSelect?.(id)}>
              {id}
            </button>
          ))}
          <span>{kind}</span>
        </div>
      </SubBar>
      <Filters>
        <Chips items={BUCKETS} value={buckets} onChange={setBuckets} />
      </Filters>
      <div className="onto-graph-canvas">
        <svg width={width} height={height} role="img" aria-label={`the kinds under ${kind}`}>
          <g transform={`translate(${PAD + 60}, ${PAD})`}>
            {edges.map((e, i) => {
              const weight = 1 + Math.log2(1 + (e.link?.support.for ?? 0)) * 0.6;
              // forward: from the end of the parent's label to the child. A rival parent in the same
              // column or further right: an arc on the left of both dots, clear of the labels
              const forward = e.from.x < e.to.x;
              const d = forward
                ? (() => {
                    const x1 = e.from.x + textWidth(e.from.node) + 10;
                    const x2 = e.to.x - 8;
                    const mid = (x1 + x2) / 2;
                    return `M ${x1} ${e.from.y} C ${mid} ${e.from.y}, ${mid} ${e.to.y}, ${x2} ${e.to.y}`;
                  })()
                : (() => {
                    const x1 = e.from.x - 7;
                    const x2 = e.to.x - 7;
                    const bend = Math.min(x1, x2) - 18 - Math.min(Math.abs(e.to.y - e.from.y) / 6, 40);
                    return `M ${x1} ${e.from.y} C ${bend} ${e.from.y}, ${bend} ${e.to.y}, ${x2} ${e.to.y}`;
                  })();
              return (
                <path
                  key={i}
                  className="onto-edge"
                  data-rival={e.rival || undefined}
                  data-canon={e.link?.status === "accepted" || undefined}
                  d={d}
                  strokeWidth={e.rival ? 1 : weight}
                >
                  <title>{`${e.to.node.id} is under ${e.from.node.id}: ${e.link?.support.for ?? 0} for${e.rival ? " (also proposed)" : ""}`}</title>
                </path>
              );
            })}
            {[...placed.values()].map((p) => (
              <g key={p.node.id} className="onto-gnode" data-bucket={p.node.bucket} transform={`translate(${p.x}, ${p.y})`} onClick={() => onSelect?.(p.node.id)}>
                <circle r={4} className="onto-gdot" />
                <text x={9} y={4} className="onto-glabel">
                  {p.node.label}
                  <tspan className="onto-gcount" dx={6}>
                    {p.node.total || ""}
                  </tspan>
                </text>
                {p.node.disputed && <circle cx={-9} r={2.5} className="onto-gdisputed" />}
              </g>
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}

// a rough width for a label at 13px, to start a line after it; good enough without measuring
const textWidth = (n: KindNode) => 9 + n.label.length * 7 + (n.total ? 6 + String(n.total).length * 7 : 0);
