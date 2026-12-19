// How much each proposal is believed: its support, its rivals, a confidence and a bucket.
// The thresholds are a first guess, kept here in one place to tune as rounds come in.
import { sql } from "drizzle-orm";
import type { Db } from "./db";
import type { Change } from "./proposals";
import * as t from "./schema";

export const THRESHOLDS = {
  // players: distinct players for it. 2 while the game has two players; raise it as players are added
  ready: { confidence: 0.8, players: 2, rounds: 2, rivalShare: 0.2 },
  emerging: { confidence: 0.5 },
  /** a rival this close to the leader makes a proposal disputed */
  disputed: { rivalShare: 0.8 },
};

export type Bucket = "canon" | "ready" | "emerging" | "weak" | "rejected";
export const BUCKETS: Bucket[] = ["canon", "ready", "emerging", "weak", "rejected"];

export interface Support {
  for: number;
  against: number;
  players: number;
  rounds: number;
  samples: number;
  judgeFor: number;
  judgeAgainst: number;
}

export interface Rival {
  id: string;
  object: string | null;
  for: number;
  status: string;
}

export interface ProposalView {
  id: string;
  change: Change;
  slot: string;
  subject: string;
  object: string | null;
  payload: Record<string, unknown>;
  status: string;
  support: Support;
  rivals: Rival[];
  /** the strongest rival's share of the support in this slot, 0 to 1 */
  rivalShare: number;
  confidence: number;
  bucket: Bucket;
  /** a rival close behind, or the judges against it more than for it: worth a second look, even in canon */
  disputed: boolean;
}

/** The lower bound of the Wilson interval: how sure we can be that most of the evidence agrees. */
export function wilson(yes: number, n: number, z = 1.96): number {
  if (n === 0) return 0;
  const p = yes / n;
  const z2 = z * z;
  return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
}

export function bucketOf(status: string, s: Support, confidence: number, rivalShare: number): Bucket {
  if (status === "accepted") return "canon";
  if (status === "rejected") return "rejected";
  const r = THRESHOLDS.ready;
  if (confidence >= r.confidence && s.players >= r.players && s.rounds >= r.rounds && rivalShare <= r.rivalShare)
    return "ready";
  if (confidence >= THRESHOLDS.emerging.confidence && s.players >= 2) return "emerging";
  return "weak";
}

const EMPTY: Support = { for: 0, against: 0, players: 0, rounds: 0, samples: 0, judgeFor: 0, judgeAgainst: 0 };

export interface ProposalFilter {
  /** only proposals with an assertion in this round; their support still counts every round */
  round?: string;
  change?: Change[];
  subject?: string;
  /** proposals with this kind or thing as their subject or their object */
  about?: string;
  buckets?: Bucket[];
}

export async function proposals(db: Db, filter: ProposalFilter = {}): Promise<ProposalView[]> {
  const counts = await db.execute<{
    id: string; for_n: number; against_n: number; players: number; rounds: number; samples: number;
    judge_for: number; judge_against: number;
  }>(sql`
    select a.proposal_id as id,
      count(*) filter (where a.stance = 'for')::int as for_n,
      count(*) filter (where a.stance = 'against')::int as against_n,
      count(distinct a.actor_id) filter (where a.stance = 'for' and ac.role = 'player')::int as players,
      count(distinct a.round) filter (where a.stance = 'for')::int as rounds,
      count(distinct a.sample) filter (where a.stance = 'for')::int as samples,
      count(*) filter (where a.stance = 'for' and ac.role = 'judge')::int as judge_for,
      count(*) filter (where a.stance = 'against' and ac.role = 'judge')::int as judge_against
    from ${t.assertion} a join ${t.actor} ac on ac.id = a.actor_id
    where a.proposal_id is not null
    group by a.proposal_id`);
  const support = new Map<string, Support>(
    counts.rows.map((r) => [
      r.id,
      {
        for: r.for_n, against: r.against_n, players: r.players, rounds: r.rounds, samples: r.samples,
        judgeFor: r.judge_for, judgeAgainst: r.judge_against,
      },
    ]),
  );

  let touched: Set<string> | null = null;
  if (filter.round) {
    const rows = await db.execute<{ id: string }>(
      sql`select distinct proposal_id as id from ${t.assertion} where round = ${filter.round} and proposal_id is not null`,
    );
    touched = new Set(rows.rows.map((r) => r.id));
  }

  const all = await db.select().from(t.proposal);
  const bySlot = new Map<string, typeof all>();
  for (const p of all) bySlot.set(p.slot, [...(bySlot.get(p.slot) ?? []), p]);

  const views = all.map((p): ProposalView => {
    const s = support.get(p.id) ?? EMPTY;
    const rivals = (bySlot.get(p.slot) ?? [])
      .filter((o) => o.id !== p.id)
      .map((o) => ({ id: o.id, object: o.object, for: support.get(o.id)?.for ?? 0, status: o.status }))
      .sort((a, b) => b.for - a.for);
    const rivalFor = rivals.reduce((sum, r) => sum + r.for, 0);
    const top = rivals[0]?.for ?? 0;
    const rivalShare = top + s.for === 0 ? 0 : top / (top + s.for);
    const confidence = wilson(s.for, s.for + s.against + rivalFor);
    const disputed =
      (top > 0 && top >= s.for * THRESHOLDS.disputed.rivalShare) || (s.judgeAgainst > 0 && s.judgeAgainst >= s.judgeFor);
    return {
      id: p.id, change: p.change as Change, slot: p.slot, subject: p.subject, object: p.object, payload: p.payload,
      status: p.status, support: s, rivals, rivalShare, confidence, bucket: bucketOf(p.status, s, confidence, rivalShare),
      disputed,
    };
  });

  return views
    .filter((v) => !touched || touched.has(v.id))
    .filter((v) => !filter.change || filter.change.includes(v.change))
    .filter((v) => !filter.subject || v.subject === filter.subject)
    .filter((v) => !filter.about || v.subject === filter.about || v.object === filter.about)
    .filter((v) => !filter.buckets || filter.buckets.includes(v.bucket))
    .sort((a, b) => b.support.for - a.support.for || a.id.localeCompare(b.id));
}
