// How each player did, and how far each judge can be trusted. There are no answer keys: a claim is
// right when a decision says so, and where nothing is decided yet, when the judge's reply to that very
// claim agreed. So scores change as canon grows; they are counted again every time, never stored.
//
//   signal      of the things a player found, the share that are worth keeping
//   coverage    of the things worth keeping in a sample, the share a turn found
//   naming      of the kinds a player gave its things, the share that are right
//   placement   of the parents a player gave its kinds, the share that are right
//   steadiness  how alike a player's tries of one sample are: the things it found and their kinds
//   lead        how many accepted kinds, parents, aliases and splits a player was first to propose
//
// The score is the mean of the first five that have anything to go on, 0 to 100. Lead is a count.
import { sql } from "drizzle-orm";
import type { Db } from "./db";
import { mergeMap, resolve } from "./merges";
import { proposals, type ProposalView } from "./support";
import * as t from "./schema";

export interface Ratio {
  right: number;
  of: number;
}

export interface PlayerScore {
  actor: string;
  turns: number;
  things: number;
  signal: Ratio;
  coverage: Ratio;
  naming: Ratio;
  placement: Ratio;
  /** the mean likeness of a sample's tries, 0 to 1, and how many samples had two tries or more */
  steadiness: { value: number; samples: number };
  lead: number;
  /** 0 to 100, or null when nothing is decided or judged yet */
  score: number | null;
}

export interface JudgeScore {
  actor: string;
  marks: number;
  /** of its marks on proposals now decided, the share the decision agrees with */
  precision: Ratio;
  /** the share of its marks that agree with the player: near 1 means it adds little */
  agreeing: number;
}

export interface Scores {
  players: PlayerScore[];
  judges: JudgeScore[];
}

type Row = {
  id: string;
  actor: string;
  role: string;
  round: string;
  run: string;
  sample: string;
  proposal: string | null;
  stance: "for" | "against";
  replies: string | null;
};

const pct = (r: Ratio) => (r.of ? r.right / r.of : null);

export async function scores(db: Db, o: { round?: string } = {}): Promise<Scores> {
  const rows = (
    await db.execute<Row>(sql`
      select a.id, a.actor_id as actor, ac.role, a.round, a.run, a.sample, a.proposal_id as proposal, a.stance, a.replies_to as replies
      from ${t.assertion} a join ${t.actor} ac on ac.id = a.actor_id
      where a.proposal_id is not null`)
  ).rows;
  const views = await proposals(db);
  const byId = new Map(views.map((v) => [v.id, v]));
  const accepted = new Map(views.filter((v) => v.status === "accepted").map((v) => [v.slot, v]));
  const merges = mergeMap(views);
  const kindOf = (k: string | null) => (k ? resolve(merges, k).kind : null);

  // what a decision says of a proposal: right, wrong, or nothing yet
  const decided = (p: ProposalView): boolean | undefined => {
    if (p.status === "accepted") return true;
    if (p.status === "rejected") return false;
    const won = accepted.get(p.slot);
    if (!won) return undefined;
    // a rival won, but if both end up as the same kind once merges are read, it was right after all
    return p.object !== null && kindOf(p.object) === kindOf(won.object);
  };
  // the judge's word on one assertion: its reply in the same turn
  const replies = new Map<string, "for" | "against">();
  for (const r of rows) if (r.role === "judge" && r.replies) replies.set(r.replies, r.stance);
  const verdict = (r: Row): boolean | undefined => {
    const p = byId.get(r.proposal!);
    if (!p) return undefined;
    const d = decided(p);
    if (d !== undefined) return d;
    const j = replies.get(r.id);
    return j === undefined ? undefined : j === "for";
  };

  const inRound = (r: Row) => !o.round || r.round === o.round;
  const mine = rows.filter((r) => r.role === "player" && r.stance === "for" && inRound(r));

  // the things worth keeping in each sample: decided so, or else the judges for them more than against
  const good = new Map<string, Set<string>>();
  for (const p of views) {
    if (p.change !== "thing_found") continue;
    const d = decided(p) ?? (p.support.judgeFor > p.support.judgeAgainst ? true : p.support.judgeAgainst > p.support.judgeFor ? false : undefined);
    if (!d) continue;
    const sample = p.subject.slice(0, p.subject.indexOf("#"));
    good.set(sample, (good.get(sample) ?? new Set()).add(p.id));
  }

  // who was first with each accepted change to the ontology
  const firsts = new Map<string, number>();
  const firstRound = new Map<string, string>();
  for (const r of rows) {
    if (r.role !== "player" || r.stance !== "for") continue;
    const p = byId.get(r.proposal!);
    if (!p || p.status !== "accepted" || !p.change.startsWith("kind_")) continue;
    const was = firstRound.get(p.id);
    if (!was || r.round < was) firstRound.set(p.id, r.round);
  }
  const credited = new Set<string>();
  for (const r of rows) {
    if (r.role !== "player" || r.stance !== "for" || firstRound.get(r.proposal!) !== r.round) continue;
    const key = `${r.actor}|${r.proposal}`;
    if (credited.has(key)) continue;
    credited.add(key);
    firsts.set(r.actor, (firsts.get(r.actor) ?? 0) + 1);
  }

  const players: PlayerScore[] = [];
  for (const actor of [...new Set(mine.map((r) => r.actor))].sort()) {
    const own = mine.filter((r) => r.actor === actor);
    const change = (r: Row) => byId.get(r.proposal!)?.change;
    const tally = (keep: (r: Row) => boolean): Ratio => {
      const out = { right: 0, of: 0 };
      for (const r of own.filter(keep)) {
        const v = verdict(r);
        if (v === undefined) continue;
        out.of++;
        if (v) out.right++;
      }
      return out;
    };

    const runs = new Map<string, Row[]>();
    for (const r of own) runs.set(r.run, [...(runs.get(r.run) ?? []), r]);
    const coverage = { right: 0, of: 0 };
    for (const turn of runs.values()) {
      const sample = turn[0]!.sample;
      const want = good.get(sample);
      if (!want?.size) continue;
      const found = new Set(turn.filter((r) => change(r) === "thing_found").map((r) => r.proposal!));
      coverage.of += want.size;
      for (const id of want) if (found.has(id)) coverage.right++;
    }

    // steadiness: for each sample tried twice or more, how alike the tries' things and kinds are
    const bySample = new Map<string, Set<string>[]>();
    for (const turn of runs.values()) {
      const kinds = new Set(
        turn.filter((r) => change(r) === "thing_is_a").map((r) => `${byId.get(r.proposal!)!.subject}>${kindOf(byId.get(r.proposal!)!.object)}`),
      );
      bySample.set(turn[0]!.sample, [...(bySample.get(turn[0]!.sample) ?? []), kinds]);
    }
    let likeness = 0;
    let samples = 0;
    for (const tries of bySample.values()) {
      if (tries.length < 2) continue;
      let sum = 0;
      let pairs = 0;
      for (let i = 0; i < tries.length; i++)
        for (let j = i + 1; j < tries.length; j++) {
          const a = tries[i]!;
          const b = tries[j]!;
          const union = new Set([...a, ...b]).size;
          sum += union ? [...a].filter((x) => b.has(x)).length / union : 1;
          pairs++;
        }
      likeness += sum / pairs;
      samples++;
    }

    const score: PlayerScore = {
      actor,
      turns: runs.size,
      things: own.filter((r) => change(r) === "thing_found").length,
      signal: tally((r) => change(r) === "thing_found"),
      coverage,
      naming: tally((r) => change(r) === "thing_is_a"),
      placement: tally((r) => change(r) === "kind_is_a"),
      steadiness: { value: samples ? likeness / samples : 0, samples },
      lead: firsts.get(actor) ?? 0,
      score: null,
    };
    const parts = [pct(score.signal), pct(score.coverage), pct(score.naming), pct(score.placement), samples ? score.steadiness.value : null].filter(
      (x): x is number => x !== null,
    );
    // steadiness alone says nothing about being right: a score needs at least one of the others
    score.score = parts.length > (samples ? 1 : 0) ? Math.round((100 * parts.reduce((a, b) => a + b, 0)) / parts.length) : null;
    players.push(score);
  }

  const judges: JudgeScore[] = [];
  const marks = rows.filter((r) => r.role === "judge" && inRound(r));
  for (const actor of [...new Set(marks.map((r) => r.actor))].sort()) {
    const own = marks.filter((r) => r.actor === actor);
    const precision = { right: 0, of: 0 };
    for (const r of own) {
      const p = byId.get(r.proposal!);
      const d = p ? decided(p) : undefined;
      if (d === undefined) continue;
      precision.of++;
      if ((r.stance === "for") === d) precision.right++;
    }
    const answering = own.filter((r) => r.replies);
    judges.push({
      actor, marks: own.length, precision,
      agreeing: answering.length ? answering.filter((r) => r.stance === "for").length / answering.length : 0,
    });
  }
  return { players, judges };
}
