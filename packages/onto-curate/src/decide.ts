// Decisions: what a person does with proposals. Each one is a row here and, through the log, a line
// in a file, so replaying the file over a rebuilt database gives the same canon.
import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "./db";
import { ROOT } from "./normalize";
import { proposals, type ProposalView } from "./support";
import * as t from "./schema";

export type Action = "accept" | "reject" | "reopen";

export interface DecisionRecord {
  proposal: string;
  action: Action;
  by: string;
  at: string;
  note?: string;
  batch?: string;
}

/** Where decisions are kept outside the database: files.ts has one that appends to a JSONL file. */
export interface DecisionLog {
  append(record: DecisionRecord): void | Promise<void>;
}

const STATUS: Record<Action, string> = { accept: "accepted", reject: "rejected", reopen: "proposed" };

async function apply(db: Db, d: DecisionRecord): Promise<void> {
  const [p] = await db.select().from(t.proposal).where(eq(t.proposal.id, d.proposal));
  if (!p) throw new Error(`no proposal ${d.proposal}`);
  await db.transaction(async (tx) => {
    const [{ next } = { next: 1 }] = (
      await tx.execute<{ next: number }>(sql`select coalesce(max(seq), 0)::int + 1 as next from ${t.decision}`)
    ).rows;
    await tx.insert(t.decision).values({
      seq: next, proposalId: d.proposal, action: d.action, by: d.by, note: d.note ?? null, batch: d.batch ?? null, at: d.at,
    });
    // one accepted proposal per slot: accepting a rival puts the one before it back to proposed
    if (d.action === "accept")
      await tx
        .update(t.proposal)
        .set({ status: "proposed" })
        .where(and(eq(t.proposal.slot, p.slot), eq(t.proposal.status, "accepted"), ne(t.proposal.id, p.id)));
    await tx.update(t.proposal).set({ status: STATUS[d.action] }).where(eq(t.proposal.id, p.id));
  });
}

/** Make one decision, and keep it in the log. */
export async function decide(
  db: Db,
  d: Omit<DecisionRecord, "at"> & { at?: string },
  log?: DecisionLog,
): Promise<DecisionRecord> {
  const record: DecisionRecord = { ...d, at: d.at ?? new Date().toISOString() };
  await apply(db, record);
  await log?.append(record);
  return record;
}

/** Make the same decision on many proposals, as one batch that can be undone together. */
export async function decideMany(
  db: Db,
  ids: string[],
  d: { action: Action; by: string; note?: string; batch?: string },
  log?: DecisionLog,
): Promise<DecisionRecord[]> {
  const batch = d.batch ?? `batch-${new Date().toISOString()}`;
  const out: DecisionRecord[] = [];
  for (const proposal of ids) out.push(await decide(db, { ...d, proposal, batch }, log));
  return out;
}

/** Undo a batch: its proposals go back to proposed. The undo is decisions too, so history keeps both. */
export async function undoBatch(db: Db, batch: string, by: string, log?: DecisionLog): Promise<DecisionRecord[]> {
  const rows = await db.select().from(t.decision).where(eq(t.decision.batch, batch));
  const ids = [...new Set(rows.map((r) => r.proposalId))];
  return decideMany(db, ids, { action: "reopen", by, note: `undo ${batch}` }, log);
}

/** Replay decisions from a log over a freshly ingested database. */
export async function replay(db: Db, records: Iterable<DecisionRecord>): Promise<number> {
  let n = 0;
  for (const r of records) {
    try {
      await apply(db, r);
      n++;
    } catch {
      // a decision on a proposal no turn makes any more (its files were deleted): skipped, not fatal
    }
  }
  return n;
}

/**
 * Accept a kind as a node: the kind itself and its leading parent link, and the same for each
 * proposed ancestor up to the first one already in canon. One click, every decision it needs.
 */
export async function acceptNode(
  db: Db,
  kind: string,
  d: { by: string; note?: string; batch?: string },
  log?: DecisionLog,
): Promise<DecisionRecord[]> {
  const views = await proposals(db, { change: ["kind_new", "kind_is_a"] });
  const kindOf = new Map(views.filter((v) => v.change === "kind_new").map((v) => [v.subject, v]));
  const parentsOf = new Map<string, ProposalView[]>();
  for (const v of views.filter((v) => v.change === "kind_is_a"))
    parentsOf.set(v.subject, [...(parentsOf.get(v.subject) ?? []), v]);

  const ids: string[] = [];
  let at: string | null = kind;
  const seen = new Set<string>();
  while (at && at !== ROOT && !seen.has(at)) {
    seen.add(at);
    const k = kindOf.get(at);
    if (!k) throw new Error(`no kind ${at}`);
    if (k.status !== "accepted") ids.push(k.id);
    const links: ProposalView[] = parentsOf.get(at) ?? [];
    const link: ProposalView | undefined = links.find((l) => l.status === "accepted") ?? links.filter((l) => l.status !== "rejected")[0];
    if (!link) break;
    if (link.status !== "accepted") ids.push(link.id);
    at = kindOf.get(link.object ?? "")?.status === "accepted" ? null : link.object;
  }
  return decideMany(db, ids, { action: "accept", ...d }, log);
}
