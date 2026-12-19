// Which kinds fold into which. An accepted alias ("bicycle" means bike) folds the kind bicycle into
// bike; an accepted split (firm tofu is tofu with texture: firm) folds firm tofu into tofu and gives
// its things that attribute. The tree, the things and the digest read through this map, so a merge
// is undone by reopening its proposal, like any other decision.

export interface Merge {
  into: string;
  /** set by a split: the attribute the folded kind's things get */
  attr?: { name: string; value: string };
  proposal: string;
}

interface Row {
  id: string;
  change: string;
  subject: string;
  object: string | null;
  payload: Record<string, unknown>;
  status: string;
}

export function mergeMap(rows: Row[]): Map<string, Merge> {
  const out = new Map<string, Merge>();
  for (const r of rows) {
    if (r.status !== "accepted" || !r.object || r.subject === r.object) continue;
    if (r.change === "kind_alias") out.set(r.subject, { into: r.object, proposal: r.id });
    if (r.change === "kind_to_attr")
      out.set(r.subject, { into: r.object, proposal: r.id, attr: { name: String(r.payload.attr), value: String(r.payload.value) } });
  }
  return out;
}

/** Where a kind ends up, following merges to the end, and the attributes picked up on the way. */
export function resolve(map: Map<string, Merge>, kind: string): { kind: string; attrs: Record<string, string> } {
  const attrs: Record<string, string> = {};
  const seen = new Set<string>();
  let at = kind;
  while (map.has(at) && !seen.has(at)) {
    seen.add(at);
    const m = map.get(at)!;
    if (m.attr && !(m.attr.name in attrs)) attrs[m.attr.name] = m.attr.value;
    at = m.into;
  }
  return { kind: at, attrs };
}
