// Canon as data: the kinds a person has accepted, in tree order, each with its parent, its aliases and
// its attributes. `canon` is the snapshot kept in git so a change to canon shows as a diff; `release`
// is the same, frozen with a version, as the file a person's account loads. Things are not in either:
// they come from samples, and an ontology release holds only kinds.
import type { Db } from "./db";
import { ROOT } from "./normalize";
import { proposals } from "./support";
import { things, tree, type KindNode } from "./tree";

export interface ReleaseAttribute {
  name: string;
  /** values seen or defined, most common first */
  values: string[];
  /** defined: an accepted split says so (firm tofu is tofu with texture: firm); seen: on its things */
  from: "defined" | "seen";
}

export interface ReleaseKind {
  id: string;
  label: string;
  gloss: string | null;
  level: string | null;
  /** null only for the root */
  parent: string | null;
  aliases: string[];
  attributes: ReleaseAttribute[];
}

export interface Canon {
  format: "elm-onto-canon";
  root: string;
  kinds: ReleaseKind[];
}

export interface Release extends Omit<Canon, "format"> {
  format: "elm-onto-release";
  version: string;
  created: string;
  note?: string;
}

const VALUES = 12;

export async function canon(db: Db): Promise<Canon> {
  const nodes = await tree(db, { buckets: ["canon"] });
  const byId = new Map(nodes.map((n) => [n.id, n]));

  // attributes: defined by accepted splits, and seen on canon things of each kind
  const counts = new Map<string, Map<string, Map<string, number>>>();
  const defined = new Map<string, Set<string>>();
  const count = (kind: string, name: string, value: string, n = 1) => {
    const byName = counts.get(kind) ?? new Map<string, Map<string, number>>();
    counts.set(kind, byName);
    const byValue = byName.get(name) ?? new Map<string, number>();
    byName.set(name, byValue);
    byValue.set(value, (byValue.get(value) ?? 0) + n);
  };
  for (const p of await proposals(db, { change: ["kind_to_attr"], buckets: ["canon"] })) {
    const kind = p.object!;
    const name = String(p.payload.attr);
    defined.set(kind, (defined.get(kind) ?? new Set()).add(name));
    count(kind, name, String(p.payload.value), 0);
  }
  // every thing not rejected whose kind is in canon: accepting things one by one is not needed for this
  for (const t of await things(db, { buckets: ["canon", "ready", "emerging", "weak"] }))
    if (t.kind && byId.has(t.kind)) for (const [k, v] of Object.entries(t.attrs)) count(t.kind, k, v);

  const attributesOf = (kind: string): ReleaseAttribute[] =>
    [...(counts.get(kind) ?? new Map<string, Map<string, number>>())]
      .map(([name, values]) => ({
        name,
        values: [...values].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, VALUES).map(([v]) => v),
        from: (defined.get(kind)?.has(name) ? "defined" : "seen") as ReleaseAttribute["from"],
      }))
      .sort((a, b) => (a.from === b.from ? a.name.localeCompare(b.name) : a.from === "defined" ? -1 : 1));

  // depth first from the root, so a parent always comes before its kinds
  const kinds: ReleaseKind[] = [];
  const walk = (n: KindNode) => {
    kinds.push({
      id: n.id, label: n.label, gloss: n.gloss, level: n.level, parent: n.parent, aliases: [...n.aliases].sort(), attributes: attributesOf(n.id),
    });
    for (const c of n.children) {
      const child = byId.get(c);
      if (child) walk(child);
    }
  };
  const root = byId.get(ROOT);
  if (root) walk(root);
  return { format: "elm-onto-canon", root: ROOT, kinds };
}

const parse = (v: string) => v.split(".").map(Number);
/** a.b.c, each a whole number */
export const isVersion = (v: string) => /^\d+\.\d+\.\d+$/.test(v);
/** -1, 0 or 1 */
export function compareVersions(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1;
  return 0;
}

export async function release(db: Db, version: string, o: { note?: string; after?: string[] } = {}): Promise<Release> {
  if (!isVersion(version)) throw new Error(`a version is three whole numbers, like 0.1.0: not ${version}`);
  const later = (o.after ?? []).filter((v) => compareVersions(v, version) >= 0);
  if (later.length) throw new Error(`version ${version} is not after ${later.sort(compareVersions).at(-1)}, which is out already`);
  const c = await canon(db);
  if (c.kinds.length < 2) throw new Error("canon has no kinds but thing: accept some first");
  return { format: "elm-onto-release", version, created: new Date().toISOString(), ...(o.note ? { note: o.note } : {}), root: c.root, kinds: c.kinds };
}
