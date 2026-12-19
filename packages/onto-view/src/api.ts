// What the views need from a host: an OntoApi. httpOnto talks to onto-curate's routes over HTTP;
// a test or another host can pass anything with the same shape.
import type {
  Action, Bucket, Change, DecisionRecord, DecisionRow, Evidence, KindNode, ProposalView, RoundInfo, Scores, ThingRow,
} from "@elm/onto-curate";

export interface ProposalQuery {
  round?: string;
  change?: Change[];
  subject?: string;
  about?: string;
  buckets?: Bucket[];
}

export interface KindDetail {
  node: KindNode | null;
  /** set when this kind has been folded into another, by an accepted alias or split */
  mergedInto: { kind: string; proposal: string } | null;
  proposals: ProposalView[];
  rethinks: Evidence[];
  history: DecisionRow[];
}

export interface Batch {
  batch: string | null;
  decisions: DecisionRecord[];
}

export interface OntoApi {
  rounds(): Promise<RoundInfo[]>;
  proposals(q?: ProposalQuery): Promise<ProposalView[]>;
  evidence(proposal: string): Promise<Evidence[]>;
  tree(buckets?: Bucket[]): Promise<KindNode[]>;
  things(q: { kind?: string; thing?: string; inherited?: boolean; buckets?: Bucket[] }): Promise<ThingRow[]>;
  kind(id: string): Promise<KindDetail>;
  history(subject?: string): Promise<DecisionRow[]>;
  scores(round?: string): Promise<Scores>;
  decide(proposal: string, action: Action, note?: string): Promise<DecisionRecord>;
  decideMany(ids: string[], action: Action, note?: string): Promise<Batch>;
  acceptNode(kind: string): Promise<Batch>;
  moveKind(kind: string, parent: string): Promise<Batch>;
  renameKind(kind: string, to: string): Promise<Batch>;
  undo(batch: string): Promise<DecisionRecord[]>;
}

export function httpOnto(base: string): OntoApi {
  const query = (q: Record<string, string | string[] | boolean | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) {
      if (v === undefined || v === false) continue;
      params.set(k, Array.isArray(v) ? v.join(",") : v === true ? "1" : v);
    }
    const s = params.toString();
    return s ? `?${s}` : "";
  };
  const get = async <T>(path: string): Promise<T> => {
    const r = await fetch(`${base}${path}`);
    if (!r.ok) throw new Error((await r.json().catch(() => ({ error: r.statusText }))).error);
    return r.json() as Promise<T>;
  };
  const post = async <T>(path: string, body: unknown): Promise<T> => {
    const r = await fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({ error: r.statusText }))).error);
    return r.json() as Promise<T>;
  };
  return {
    rounds: () => get("/rounds"),
    proposals: (q = {}) => get(`/proposals${query({ ...q })}`),
    evidence: (proposal) => get(`/evidence${query({ proposal })}`),
    tree: (buckets) => get(`/tree${query({ buckets })}`),
    things: (q) => get(`/things${query(q)}`),
    kind: (id) => get(`/kind${query({ id })}`),
    history: (subject) => get(`/history${query({ subject })}`),
    scores: (round) => get(`/scores${query({ round })}`),
    decide: (proposal, action, note) => post("/decide", { proposal, action, note }),
    decideMany: (ids, action, note) => post("/decide-many", { ids, action, note }),
    acceptNode: (kind) => post("/accept-node", { kind }),
    moveKind: (kind, parent) => post("/move", { kind, parent }),
    renameKind: (kind, to) => post("/rename", { kind, to }),
    undo: (batch) => post("/undo", { batch }),
  };
}
