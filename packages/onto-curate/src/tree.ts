// The ontology as the views see it: kinds in a tree with their things counted, the things themselves,
// and the digest players are shown. Each reads through a perspective: the buckets to include.
import type { Db } from "./db";
import { ROOT } from "./normalize";
import { proposals, type Bucket, type ProposalView } from "./support";
import * as t from "./schema";

export interface KindNode {
  id: string;
  label: string;
  gloss: string | null;
  level: string | null;
  bucket: Bucket;
  confidence: number;
  disputed: boolean;
  /** the accepted parent, or else the one with the most support */
  parent: string | null;
  parentBucket: Bucket | null;
  /** how many parents are proposed for it, the one shown included */
  parents: number;
  aliases: string[];
  children: string[];
  /** things whose kind is this one */
  direct: number;
  /** things whose kind is this one or any kind under it */
  total: number;
}

export interface ThingRow {
  id: string;
  sample: string;
  text: string;
  kind: string | null;
  kindBucket: Bucket | null;
  bucket: Bucket;
  /** each attribute's most common value across the assertions about the thing */
  attrs: Record<string, string>;
}

export interface Perspective {
  buckets?: Bucket[];
}

const ALL: Bucket[] = ["canon", "ready", "emerging", "weak"];

// the proposal that wins a slot: the accepted one, else the one with the most support that is not rejected
function leader(views: ProposalView[] | undefined): ProposalView | undefined {
  if (!views) return undefined;
  return views.find((v) => v.status === "accepted") ?? views.find((v) => v.status !== "rejected");
}

function group<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) out.set(key(item), [...(out.get(key(item)) ?? []), item]);
  return out;
}

async function load(db: Db) {
  const views = await proposals(db);
  const byChange = group(views, (v) => v.change);
  return {
    kinds: await db.select().from(t.kind),
    things: await db.select().from(t.thing),
    kindNew: new Map((byChange.get("kind_new") ?? []).map((v) => [v.subject, v])),
    parents: group(byChange.get("kind_is_a") ?? [], (v) => v.subject),
    aliases: group(byChange.get("kind_alias") ?? [], (v) => v.object ?? ""),
    found: new Map((byChange.get("thing_found") ?? []).map((v) => [v.subject, v])),
    kindOf: group(byChange.get("thing_is_a") ?? [], (v) => v.subject),
  };
}

export async function things(db: Db, p: Perspective & { kind?: string; inherited?: boolean } = {}): Promise<ThingRow[]> {
  const data = await load(db);
  const show = new Set(p.buckets ?? ALL);
  const attrsOf = await attributes(db);
  let rows = data.things
    .map((th): ThingRow => {
      const kindLink = leader(data.kindOf.get(th.id));
      return {
        id: th.id, sample: th.sample, text: th.text, kind: kindLink?.object ?? null, kindBucket: kindLink?.bucket ?? null,
        bucket: data.found.get(th.id)?.bucket ?? "weak", attrs: attrsOf.get(th.id) ?? {},
      };
    })
    .filter((r) => show.has(r.bucket));
  if (p.kind) {
    const within = p.inherited ? await subtree(db, p.kind, p) : new Set([p.kind]);
    rows = rows.filter((r) => r.kind && within.has(r.kind));
  }
  return rows.sort((a, b) => a.sample.localeCompare(b.sample) || a.text.localeCompare(b.text));
}

// most common value of each attribute, over every assertion that gave the thing attributes
async function attributes(db: Db): Promise<Map<string, Record<string, string>>> {
  const rows = await db.select({ subject: t.assertion.subject, payload: t.assertion.payload }).from(t.assertion);
  const votes = new Map<string, Map<string, Map<string, number>>>();
  for (const r of rows) {
    const attrs = r.payload.attrs as Record<string, string> | undefined;
    if (!attrs || !r.subject.includes("#")) continue;
    const byAttr = votes.get(r.subject) ?? new Map();
    votes.set(r.subject, byAttr);
    for (const [k, v] of Object.entries(attrs)) {
      const byValue: Map<string, number> = byAttr.get(k) ?? new Map();
      byAttr.set(k, byValue);
      byValue.set(v, (byValue.get(v) ?? 0) + 1);
    }
  }
  const out = new Map<string, Record<string, string>>();
  for (const [thing, byAttr] of votes) {
    const pick: Record<string, string> = {};
    for (const [k, byValue] of byAttr) pick[k] = [...byValue.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    out.set(thing, pick);
  }
  return out;
}

async function subtree(db: Db, kind: string, p: Perspective): Promise<Set<string>> {
  const nodes = await tree(db, p);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Set<string>();
  const walk = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    for (const c of byId.get(id)?.children ?? []) walk(c);
  };
  walk(kind);
  return out;
}

/** The kinds in the perspective, each under its leading parent, with things counted down the tree. */
export async function tree(db: Db, p: Perspective = {}): Promise<KindNode[]> {
  const data = await load(db);
  const show = new Set(p.buckets ?? ALL);
  show.add("canon"); // the root is always canon; canon kinds anchor every other perspective's paths
  const nodes = new Map<string, KindNode>();
  for (const k of data.kinds) {
    const v = data.kindNew.get(k.id);
    const bucket: Bucket = k.id === ROOT ? "canon" : (v?.bucket ?? "weak");
    if (k.id !== ROOT && !(p.buckets ?? ALL).includes(bucket)) continue;
    const link = leader(data.parents.get(k.id));
    nodes.set(k.id, {
      id: k.id, label: k.label, gloss: k.gloss, level: k.level, bucket, confidence: v?.confidence ?? 1,
      disputed: v?.disputed ?? false, parent: k.id === ROOT ? null : (link?.object ?? ROOT),
      parentBucket: link?.bucket ?? null, parents: data.parents.get(k.id)?.length ?? 0,
      aliases: (data.aliases.get(k.id) ?? []).filter((a) => show.has(a.bucket)).map((a) => String(a.payload.label ?? a.subject)),
      children: [], direct: 0, total: 0,
    });
  }
  // a kind whose parent is out of view hangs from its nearest ancestor in view, or from the root
  for (const n of nodes.values()) {
    let parent = n.parent;
    const seen = new Set<string>([n.id]);
    while (parent && !nodes.has(parent) && !seen.has(parent)) {
      seen.add(parent);
      parent = leader(data.parents.get(parent))?.object ?? ROOT;
    }
    n.parent = n.id === ROOT ? null : parent && nodes.has(parent) && !seen.has(parent) ? parent : ROOT;
    if (n.parent) nodes.get(n.parent)?.children.push(n.id);
  }
  for (const th of data.things) {
    const found = data.found.get(th.id);
    if (found?.bucket === "rejected") continue;
    const kind = leader(data.kindOf.get(th.id))?.object;
    const node = kind ? nodes.get(kind) : undefined;
    if (node) node.direct++;
  }
  const count = (id: string, seen = new Set<string>()): number => {
    const n = nodes.get(id);
    if (!n || seen.has(id)) return 0;
    seen.add(id);
    n.total = n.direct + n.children.reduce((sum, c) => sum + count(c, seen), 0);
    return n.total;
  };
  count(ROOT);
  for (const n of nodes.values()) n.children.sort();
  return [...nodes.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * The digest: the ontology as a player sees it, short. Labels only, up to two aliases each, and a
 * kind whose children are all leaves on one line: "food: bread, egg, tofu (doufu)".
 */
export async function digest(db: Db, p: Perspective = { buckets: ["canon", "ready"] }): Promise<string> {
  const nodes = new Map((await tree(db, p)).map((n) => [n.id, n]));
  const name = (n: KindNode) => (n.aliases.length ? `${n.label} (${n.aliases.slice(0, 2).join(", ")})` : n.label);
  const lines: string[] = [];
  const walk = (id: string, depth: number) => {
    const n = nodes.get(id);
    if (!n) return;
    const kids = n.children.map((c) => nodes.get(c)).filter((c): c is KindNode => !!c);
    const pad = "  ".repeat(depth);
    if (kids.length && kids.every((k) => k.children.length === 0) && depth > 0)
      lines.push(`${pad}${name(n)}: ${kids.map(name).join(", ")}`);
    else {
      lines.push(`${pad}${name(n)}`);
      for (const k of kids) walk(k.id, depth + 1);
    }
  };
  walk(ROOT, 0);
  return lines.join("\n");
}
