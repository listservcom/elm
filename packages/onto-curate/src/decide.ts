// Decisions: what a person does with proposals. Each one is a row here and, through the log, a line
// in a file, so replaying the file over a rebuilt database gives the same canon.
import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "./db";
import { mergeMap, resolve } from "./merges";
import { ROOT, kindId } from "./normalize";
import { kindAlias, kindIsA, kindNew, type ProposalRow } from "./proposals";
import { proposals, type ProposalView } from "./support";
import * as t from "./schema";

/** propose: a person's own proposal, such as a new parent or a new name. It is kept in the log too,
 *  so a rebuild has it before the decisions that accept it. */
export type Action = "accept" | "reject" | "reopen" | "propose";

export interface DecisionRecord {
  proposal: string;
  action: Action;
  by: string;
  at: string;
  note?: string;
  batch?: string;
  /** for propose: the proposal itself */
  row?: ProposalRow;
}

/** Where decisions are kept outside the database: files.ts has one that appends to a JSONL file. */
export interface DecisionLog {
  append(record: DecisionRecord): void | Promise<void>;
}

const STATUS: Record<Exclude<Action, "propose">, string> = { accept: "accepted", reject: "rejected", reopen: "proposed" };

/** An accepted merge or parent that would make a loop: thing > food > tofu > food, or bike = bicycle = bike. */
async function loop(db: Db, p: typeof t.proposal.$inferSelect): Promise<string | null> {
  if (!p.object || !["kind_alias", "kind_to_attr", "kind_is_a"].includes(p.change)) return null;
  const rows = await db.select().from(t.proposal).where(eq(t.proposal.status, "accepted"));
  const merges = mergeMap(rows);
  const target = resolve(merges, p.object).kind;
  const subject = resolve(merges, p.subject).kind;
  if (target === subject) return `${p.subject} and ${p.object} are already the same kind`;
  if (p.change !== "kind_is_a") return resolve(merges, p.object).kind === p.subject ? `${p.object} is already folded into ${p.subject}` : null;
  const parentOf = new Map(rows.filter((r) => r.change === "kind_is_a" && r.object).map((r) => [resolve(merges, r.subject).kind, resolve(merges, r.object!).kind]));
  for (let at: string | undefined = target, seen = new Set<string>(); at && !seen.has(at); at = parentOf.get(at)) {
    if (at === subject) return `${p.object} is under ${p.subject}: putting ${p.subject} under it would make a loop`;
    seen.add(at);
  }
  return null;
}

async function apply(db: Db, d: DecisionRecord): Promise<void> {
  if (d.action === "propose") return propose(db, d);
  const [p] = await db.select().from(t.proposal).where(eq(t.proposal.id, d.proposal));
  if (!p) throw new Error(`no proposal ${d.proposal}`);
  if (d.action === "accept") {
    const why = await loop(db, p);
    if (why) throw new Error(why);
  }
  const action = d.action;
  await db.transaction(async (tx) => {
    const next = await nextSeq(tx);
    await tx.insert(t.decision).values({
      seq: next, proposalId: d.proposal, action, by: d.by, note: d.note ?? null, batch: d.batch ?? null, at: d.at,
    });
    // one accepted proposal per slot: accepting a rival puts the one before it back to proposed
    if (d.action === "accept")
      await tx
        .update(t.proposal)
        .set({ status: "proposed" })
        .where(and(eq(t.proposal.slot, p.slot), eq(t.proposal.status, "accepted"), ne(t.proposal.id, p.id)));
    await tx.update(t.proposal).set({ status: STATUS[action] }).where(eq(t.proposal.id, p.id));
  });
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
async function nextSeq(tx: Tx | Db): Promise<number> {
  const rows = (await tx.execute<{ next: number }>(sql`select coalesce(max(seq), 0)::int + 1 as next from ${t.decision}`)).rows;
  return rows[0]?.next ?? 1;
}

// a person's proposal: the proposal row, the kinds it names, and one assertion by the person for it
async function propose(db: Db, d: DecisionRecord): Promise<void> {
  const row = d.row;
  if (!row || row.id !== d.proposal) throw new Error("a proposal of your own needs its row");
  await db.transaction(async (tx) => {
    const next = await nextSeq(tx);
    await tx.insert(t.actor).values({ id: d.by, role: d.by.split(":")[0] ?? "person", name: d.by.split(":").slice(1).join(":") || d.by }).onConflictDoNothing();
    if (row.change.startsWith("kind_")) {
      const kinds = [row.subject, ...(row.object && row.change !== "kind_alias" ? [row.object] : [])].filter((k) => k !== ROOT);
      if (kinds.length) await tx.insert(t.kind).values(kinds.map((id) => ({ id, label: id }))).onConflictDoNothing();
    }
    await tx.insert(t.proposal).values(row).onConflictDoNothing();
    await tx.insert(t.assertion).values({
      id: `person-${next}`, actorId: d.by, round: "person", run: `person-${next}`, sample: "-", claim: row.change,
      proposalId: row.id, stance: "for", subject: row.subject, why: d.note ?? null, payload: {},
    }).onConflictDoNothing();
    await tx.insert(t.decision).values({
      seq: next, proposalId: row.id, action: "propose", by: d.by, note: d.note ?? null, batch: d.batch ?? null, at: d.at,
    });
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

/** Propose rows of your own and accept them, as one batch: how a person moves or renames a kind. */
async function proposeAndAccept(
  db: Db,
  rows: ProposalRow[],
  d: { by: string; note?: string; batch?: string },
  log?: DecisionLog,
): Promise<DecisionRecord[]> {
  const batch = d.batch ?? `batch-${new Date().toISOString()}`;
  const out: DecisionRecord[] = [];
  const known = new Set((await db.select({ id: t.proposal.id }).from(t.proposal)).map((r) => r.id));
  for (const row of rows) if (!known.has(row.id)) out.push(await decide(db, { proposal: row.id, action: "propose", row, by: d.by, note: d.note, batch }, log));
  const views = new Map((await proposals(db)).map((v) => [v.id, v]));
  for (const row of rows)
    if (views.get(row.id)?.status !== "accepted") out.push(await decide(db, { proposal: row.id, action: "accept", by: d.by, note: d.note, batch }, log));
  return out;
}

/** Put a kind under another parent. The parent must be a kind already. */
export async function moveKind(db: Db, kind: string, parent: string, d: { by: string; note?: string }, log?: DecisionLog) {
  const p = kindId(parent);
  const kinds = new Set((await db.select({ id: t.kind.id }).from(t.kind)).map((r) => r.id));
  if (!kinds.has(kind)) throw new Error(`no kind ${kind}`);
  if (!kinds.has(p)) throw new Error(`no kind ${p}: propose it first, or pick one that is there`);
  return proposeAndAccept(db, [...(p === ROOT ? [] : [kindNew(p)]), kindIsA(kind, p)], d, log);
}

/** Give a kind a new name: a kind with that name, under the same parent, and the old name as its alias. */
export async function renameKind(db: Db, kind: string, to: string, d: { by: string; note?: string }, log?: DecisionLog) {
  const next = kindId(to);
  if (next === kind) throw new Error(`${kind} already has that name`);
  const views = await proposals(db, { change: ["kind_is_a"], subject: kind });
  const parent = views.find((v) => v.status === "accepted")?.object ?? views.find((v) => v.status !== "rejected")?.object ?? ROOT;
  return proposeAndAccept(db, [kindNew(next), kindIsA(next, parent), kindAlias(kind, next, kind)], d, log);
}

/** Undo a batch: its proposals go back to proposed. The undo is decisions too, so history keeps both. */
export async function undoBatch(db: Db, batch: string, by: string, log?: DecisionLog): Promise<DecisionRecord[]> {
  const rows = await db.select().from(t.decision).where(and(eq(t.decision.batch, batch), ne(t.decision.action, "propose")));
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
