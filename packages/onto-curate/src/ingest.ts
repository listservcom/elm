// Reading a turn in: a player's answer, or a judge's marks on one, become assertions on proposals.
// Ingesting the same turn twice changes nothing, so a rebuild can read every file again.
import { and, eq } from "drizzle-orm";
import { readJudge, readPlayer, type PlayerAnswer, type PlayerThing } from "./answers";
import type { Db } from "./db";
import { ROOT, kindId, thingId } from "./normalize";
import { kindAlias, kindIsA, kindNew, kindToAttr, thingFound, thingIsA, type ProposalRow } from "./proposals";
import * as t from "./schema";

export interface Turn {
  round: string;
  run: string;
  sample: string;
  /** "player:plain-0.0", "judge:plain-0.0": the role, then the name */
  actor: string;
}

export interface Ingested {
  assertions: number;
  problems: string[];
  skipped: boolean;
}

/** A path as a chain of kind ids from thing down to `kind`: thing first, kind last, no repeats. */
export function chain(path: string[], kind: string): string[] {
  const ids = path.map(kindId).filter(Boolean);
  const at = ids.indexOf(kind);
  const trimmed = at >= 0 ? ids.slice(0, at + 1) : [...ids, kind];
  const out: string[] = [ROOT];
  for (const id of trimmed) if (id !== out[out.length - 1] && !out.includes(id)) out.push(id);
  return out;
}

const links = (path: string[]) => path.slice(1).map((child, i) => kindIsA(child, path[i]!));

// collects one turn's rows, then writes them together
class Writer {
  kinds = new Map<string, typeof t.kind.$inferInsert>();
  things = new Map<string, typeof t.thing.$inferInsert>();
  proposals = new Map<string, ProposalRow>();
  assertions: (typeof t.assertion.$inferInsert)[] = [];
  private seen = new Set<string>();

  constructor(readonly turn: Turn) {}

  kind(label: string, extra: { gloss?: string; level?: string } = {}): string {
    const id = kindId(label);
    if (id !== ROOT && !this.kinds.has(id)) this.kinds.set(id, { id, label: id, ...extra });
    return id;
  }

  /** A path as a chain (see chain), with a kind row for every kind on it. */
  path(path: string[], kind: string): string[] {
    const ids = chain(path, kind);
    for (const id of ids) this.kind(id);
    return ids;
  }

  thing(text: string): string {
    const id = thingId(this.turn.sample, text);
    if (!this.things.has(id)) this.things.set(id, { id, sample: this.turn.sample, text });
    return id;
  }

  /** One assertion per proposal and stance in a turn: listing tofu twice in an answer is still one claim. */
  assert(
    p: ProposalRow,
    stance: "for" | "against",
    extra: { why?: string; payload?: Record<string, unknown>; repliesTo?: string | null } = {},
  ): void {
    if (p.subject === ROOT && p.change === "kind_new") return; // the root is given
    const key = `${p.id}|${stance}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.proposals.set(p.id, p);
    this.add(p.change, p.id, stance, p.subject, extra);
  }

  /** A rethink is a note about a kind, not a change: it has no proposal. */
  note(kind: string, says: string): void {
    this.add("rethink", null, "against", kind, { why: says });
  }

  private add(
    claim: string,
    proposalId: string | null,
    stance: "for" | "against",
    subject: string,
    extra: { why?: string; payload?: Record<string, unknown>; repliesTo?: string | null },
  ): void {
    const { round, run, sample, actor } = this.turn;
    this.assertions.push({
      id: `${run}:${actor}:${this.assertions.length}`,
      actorId: actor, round, run, sample, claim, proposalId, stance, subject,
      why: extra.why ?? null, payload: extra.payload ?? {}, repliesTo: extra.repliesTo ?? null,
    });
  }

  /** A thing as a player gives it: found, of a kind, at the end of a path, with its attributes. */
  playerThing(pt: Omit<PlayerThing, "ref">): void {
    const thing = this.thing(pt.text);
    this.assert(thingFound(thing), "for", { why: pt.why, payload: { attrs: pt.attrs } });
    const kind = this.kind(pt.kind);
    const path = this.path(pt.path, kind);
    for (const k of path) this.assert(kindNew(k), "for");
    for (const link of links(path)) this.assert(link, "for");
    this.assert(thingIsA(thing, kind), "for", { payload: { attrs: pt.attrs } });
  }

  async write(db: Db): Promise<Ingested> {
    const [role, ...name] = this.turn.actor.split(":");
    await db.transaction(async (tx) => {
      await tx.insert(t.actor).values({ id: this.turn.actor, role: role ?? "player", name: name.join(":") }).onConflictDoNothing();
      if (this.kinds.size) await tx.insert(t.kind).values([...this.kinds.values()]).onConflictDoNothing();
      if (this.things.size) await tx.insert(t.thing).values([...this.things.values()]).onConflictDoNothing();
      if (this.proposals.size) await tx.insert(t.proposal).values([...this.proposals.values()]).onConflictDoNothing();
      if (this.assertions.length) await tx.insert(t.assertion).values(this.assertions).onConflictDoNothing();
      await tx.insert(t.ingested).values({ run: this.turn.run, actorId: this.turn.actor }).onConflictDoNothing();
    });
    return { assertions: this.assertions.length, problems: [], skipped: false };
  }
}

async function already(db: Db, turn: Turn): Promise<boolean> {
  const rows = await db
    .select()
    .from(t.ingested)
    .where(and(eq(t.ingested.run, turn.run), eq(t.ingested.actorId, turn.actor)));
  return rows.length > 0;
}

/** A player's answer: the things it found, the kinds it declared, its rethinks. */
export async function ingestPlayer(db: Db, turn: Turn, raw: unknown): Promise<Ingested> {
  const { answer, problems } = readPlayer(raw);
  if (await already(db, turn)) return { assertions: 0, problems, skipped: true };
  const w = new Writer(turn);
  for (const k of answer.kinds) {
    const id = w.kind(k.label, { gloss: k.gloss, level: k.level });
    w.assert(kindNew(id), "for");
    if (k.parent) {
      const parent = w.kind(k.parent);
      w.assert(kindNew(parent), "for");
      if (parent !== id) w.assert(kindIsA(id, parent), "for");
    }
    for (const alias of k.aliases) {
      const a = kindId(alias);
      if (a !== id) w.assert(kindAlias(a, id, alias), "for");
    }
  }
  for (const pt of answer.things) w.playerThing(pt);
  for (const r of answer.rethink) w.note(kindId(r.kind), r.says);
  return { ...(await w.write(db)), problems };
}

/**
 * A judge's marks on one player's turn. `judges` names the player it judged; the player's turn should
 * be ingested first, so each mark can point at the assertion it judges.
 */
export async function ingestJudge(
  db: Db,
  turn: Turn & { judges: string },
  playerRaw: unknown,
  raw: unknown,
): Promise<Ingested> {
  const { answer, problems } = readJudge(raw);
  if (await already(db, turn)) return { assertions: 0, problems, skipped: true };
  const player: PlayerAnswer = readPlayer(playerRaw).answer;
  const byRef = new Map(player.things.map((pt) => [pt.ref, pt]));

  // the player's own assertions in this run, by proposal: what each mark replies to
  const theirs = await db
    .select({ id: t.assertion.id, proposalId: t.assertion.proposalId })
    .from(t.assertion)
    .where(and(eq(t.assertion.run, turn.run), eq(t.assertion.actorId, turn.judges), eq(t.assertion.stance, "for")));
  const replyTo = new Map(theirs.map((a) => [a.proposalId, a.id]));
  const reply = (p: ProposalRow) => ({ repliesTo: replyTo.get(p.id) ?? null });

  const w = new Writer(turn);
  for (const jt of answer.things) {
    const pt = byRef.get(jt.ref);
    if (!pt) {
      problems.push(`judged thing ${jt.ref}: the player has no such thing`);
      continue;
    }
    const thing = w.thing(pt.text);
    const found = thingFound(thing);
    w.assert(found, jt.found === "signal" ? "for" : "against", { why: jt.foundWhy, ...reply(found) });
    if (jt.found === "noise") continue;

    const theirKind = kindId(pt.kind);
    const theirPath = w.path(pt.path, theirKind);
    const theirIsA = thingIsA(thing, theirKind);
    let kind = theirKind;
    if (jt.named?.mark === "agree") w.assert(theirIsA, "for", reply(theirIsA));
    if (jt.named?.mark === "better" && jt.named.kind) {
      kind = w.kind(jt.named.kind);
      w.assert(theirIsA, "against", { why: jt.named.why, ...reply(theirIsA) });
      w.assert(kindNew(kind), "for", { why: jt.named.why });
      w.assert(thingIsA(thing, kind), "for", { why: jt.named.why });
    }

    if (jt.placed?.mark === "agree") for (const link of links(theirPath)) w.assert(link, "for", reply(link));
    if (jt.placed?.mark === "better" && jt.placed.path?.length) {
      const better = w.path(jt.placed.path, kind);
      const betterIds = new Set(links(better).map((l) => l.id));
      for (const link of links(theirPath))
        if (!betterIds.has(link.id)) w.assert(link, "against", { why: jt.placed.why, ...reply(link) });
      for (const k of better) w.assert(kindNew(k), "for");
      for (const link of links(better)) w.assert(link, "for", { why: jt.placed.why, ...reply(link) });
    }

    if (jt.split?.mark === "better" && jt.split.attr && jt.split.value) {
      const parent = jt.split.kind ? w.kind(jt.split.kind) : (theirPath[theirPath.length - 2] ?? ROOT);
      // a judge sometimes marks a split the player already made (drill, with power: cordless): nothing to propose
      if (parent !== theirKind) w.assert(kindToAttr(theirKind, parent, jt.split.attr.toLowerCase(), jt.split.value.toLowerCase()), "for", {
        why: jt.split.why,
      });
    }
  }
  for (const m of answer.missed) w.playerThing(m);
  for (const r of answer.rethink) w.note(kindId(r.kind), r.says);
  return { ...(await w.write(db)), problems };
}
