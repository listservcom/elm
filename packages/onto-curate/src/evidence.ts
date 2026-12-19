// What stands behind a proposal: every assertion for or against it, with who made it, in which round
// and sample, and why. And the rounds the evidence came from.
import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "./db";
import * as t from "./schema";

export interface Evidence {
  id: string;
  actor: string;
  role: string;
  round: string;
  run: string;
  sample: string;
  stance: "for" | "against";
  why: string | null;
  payload: Record<string, unknown>;
  repliesTo: string | null;
}

export async function evidence(db: Db, proposal: string): Promise<Evidence[]> {
  const rows = await db
    .select({
      id: t.assertion.id, actor: t.assertion.actorId, role: t.actor.role, round: t.assertion.round, run: t.assertion.run,
      sample: t.assertion.sample, stance: t.assertion.stance, why: t.assertion.why, payload: t.assertion.payload,
      repliesTo: t.assertion.repliesTo,
    })
    .from(t.assertion)
    .innerJoin(t.actor, eq(t.actor.id, t.assertion.actorId))
    .where(eq(t.assertion.proposalId, proposal))
    .orderBy(desc(t.assertion.round), t.assertion.run, t.assertion.id);
  return rows as Evidence[];
}

/** The rethinks about a kind: notes from players and judges that it may be wrong. */
export async function rethinks(db: Db, kind: string): Promise<Evidence[]> {
  const rows = await db
    .select({
      id: t.assertion.id, actor: t.assertion.actorId, role: t.actor.role, round: t.assertion.round, run: t.assertion.run,
      sample: t.assertion.sample, stance: t.assertion.stance, why: t.assertion.why, payload: t.assertion.payload,
      repliesTo: t.assertion.repliesTo,
    })
    .from(t.assertion)
    .innerJoin(t.actor, eq(t.actor.id, t.assertion.actorId))
    .where(sql`${t.assertion.claim} = 'rethink' and ${t.assertion.subject} = ${kind}`)
    .orderBy(desc(t.assertion.round));
  return rows as Evidence[];
}

export type RoundInfo = {
  id: string;
  turns: number;
  samples: number;
  /** proposals with an assertion in this round that no decision has settled */
  open: number;
};

export async function rounds(db: Db): Promise<RoundInfo[]> {
  const rows = await db.execute<RoundInfo>(sql`
    select a.round as id,
      count(distinct a.run || a.actor_id)::int as turns,
      count(distinct a.sample)::int as samples,
      count(distinct a.proposal_id) filter (where p.status = 'proposed')::int as open
    from ${t.assertion} a left join ${t.proposal} p on p.id = a.proposal_id
    where a.round <> 'person'
    group by a.round order by a.round desc`);
  return rows.rows;
}

export interface DecisionRow {
  seq: number;
  proposal: string;
  action: string;
  by: string;
  note: string | null;
  batch: string | null;
  at: string;
}

/** Decisions, newest first: all of them, or those on one subject's proposals. */
export async function history(db: Db, subject?: string): Promise<DecisionRow[]> {
  const rows = await db
    .select({
      seq: t.decision.seq, proposal: t.decision.proposalId, action: t.decision.action, by: t.decision.by,
      note: t.decision.note, batch: t.decision.batch, at: t.decision.at,
    })
    .from(t.decision)
    .innerJoin(t.proposal, eq(t.proposal.id, t.decision.proposalId))
    .where(subject ? sql`${t.proposal.subject} = ${subject} or ${t.proposal.object} = ${subject}` : undefined)
    .orderBy(desc(t.decision.seq));
  return rows;
}
