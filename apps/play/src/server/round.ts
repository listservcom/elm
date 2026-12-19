// Playing a round of the ontology game: every player plays every sample a few times, the judge gives
// a second opinion on each turn, and every turn is written as a file and read into the database.
// Node only.
import { digest as digestOf, ingestJudge, ingestPlayer, readPlayer, type Db, type Turn } from "@elm/onto-curate";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ask as realAsk, jsonOf, type Asker, type Call } from "./ask";
import { judgePrompt, loadGame, loadJudge, loadPlayer, loadSample, playerPrompt, type Judge, type Player } from "./game";
import { PATHS, type Paths } from "./store";

export interface RoundOptions {
  db: Db;
  game?: string;
  /** defaults to a timestamp: 2026-12-19-1532 */
  id?: string;
  repeats?: number;
  players?: string[];
  samples?: string[];
  judge?: boolean;
  asker?: Asker;
  concurrency?: number;
  paths?: Paths;
  onTurn?: (event: TurnEvent) => void;
  /** stop: turns not yet started do not start; turns already asking finish */
  signal?: AbortSignal;
}

export interface TurnEvent {
  run: string;
  actor: string;
  error: string;
  assertions: number;
  problems: string[];
}

export interface RoundSummary {
  id: string;
  turns: number;
  judged: number;
  failed: number;
  assertions: number;
  stopped: boolean;
}

export interface Plan {
  game: string;
  players: string[];
  samples: string[];
  repeats: number;
  judge: string | null;
  /** player turns, and the judge's turns at most (it skips a turn that failed or found nothing) */
  turns: number;
  judgeTurns: number;
}

/** What a round with these options would play, without playing it, and whether it may play at all. */
export function plan(o: Omit<RoundOptions, "db">): Plan {
  const paths = o.paths ?? PATHS;
  const game = loadGame(paths.games, o.game ?? "ontology");
  const players = (o.players ?? game.players).map((name) => loadPlayer(paths.games, game.name, name));
  const judge = o.judge === false ? undefined : loadJudge(paths.games, game.name, game.judge);
  checkPlayed(paths, game.name, players, judge);
  const samples = o.samples ?? game.samples;
  for (const s of samples) loadSample(paths.games, s);
  const repeats = o.repeats ?? game.repeats;
  const turns = players.length * samples.length * repeats;
  return { game: game.name, players: players.map((p) => p.name), samples, repeats, judge: judge?.name ?? null, turns, judgeTurns: judge ? turns : 0 };
}

const stamp = () => new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "");
const stem = (sample: string) => sample.replace(/\.[^.]+$/, "");
const write = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
const callSummary = (c: Call) => ({
  model: c.model, reasoning: c.reasoning, error: c.error, inputTokens: c.inputTokens, outputTokens: c.outputTokens, seconds: c.seconds,
});

// a few at a time: model calls are slow, and many at once only run into rate limits
async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>, signal?: AbortSignal): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length && !signal?.aborted) await work(items[next++]!);
  });
  await Promise.all(lanes);
}

/**
 * A played version never changes: if an earlier round played a player (or judge) with another guide,
 * model or prompt than the files hold now, the round is refused. Make a new version instead.
 */
function checkPlayed(paths: Paths, game: string, players: Player[], judge: Judge | undefined): void {
  if (!existsSync(paths.rounds)) return;
  const next = (name: string) => name.replace(/(\d+)$/, (n) => String(Number(n) + 1));
  for (const round of readdirSync(paths.rounds)) {
    const file = join(paths.rounds, round, "round.json");
    if (!existsSync(file)) continue;
    const played = JSON.parse(readFileSync(file, "utf8")) as { game: string; players: Player[]; judge?: Judge };
    if (played.game !== game) continue;
    // a player and a judge may share a name: each is checked against its own kind
    const pairs: [Player | Judge, Player | Judge | undefined][] = [
      ...players.map((now): [Player, Player | undefined] => [now, played.players.find((p) => p.name === now.name)]),
      ...(judge ? [[judge, played.judge?.name === judge.name ? played.judge : undefined] as [Judge, Judge | undefined]] : []),
    ];
    for (const [now, then] of pairs)
      if (then && JSON.stringify(then) !== JSON.stringify(now))
        throw new Error(`${now.name} played in ${round} and has changed since: make a new version (like ${next(now.name)})`);
  }
}

export async function playRound(o: RoundOptions): Promise<RoundSummary> {
  const paths = o.paths ?? PATHS;
  const game = loadGame(paths.games, o.game ?? "ontology");
  const players = (o.players ?? game.players).map((name) => loadPlayer(paths.games, game.name, name));
  const judge = o.judge === false ? undefined : loadJudge(paths.games, game.name, game.judge);
  checkPlayed(paths, game.name, players, judge);
  const samples = o.samples ?? game.samples;
  const repeats = o.repeats ?? game.repeats;
  const asker = o.asker ?? realAsk;
  const id = o.id ?? stamp();

  const dir = join(paths.rounds, id);
  const turnsDir = join(dir, "turns");
  const callsDir = join(dir, "calls");
  mkdirSync(turnsDir, { recursive: true });
  mkdirSync(callsDir, { recursive: true });

  // every player in a round sees the same digest: the ontology as it stood when the round began
  const digest = await digestOf(o.db, { buckets: game.digest });
  write(join(dir, "round.json"), { id, game: game.name, samples, repeats, players, judge, digest, planned: players.length * samples.length * repeats });

  const summary: RoundSummary = { id, turns: 0, judged: 0, failed: 0, assertions: 0, stopped: false };
  const jobs = players.flatMap((player) =>
    samples.flatMap((sample) => Array.from({ length: repeats }, (_, i) => ({ player, sample, n: i + 1 }))),
  );

  await pool(jobs, o.concurrency ?? 3, async ({ player, sample, n }) => {
    const text = loadSample(paths.games, sample);
    const run = `${id}-${player.name}-${stem(sample)}-${n}`;
    const turn: Turn = { round: id, run, sample, actor: `player:${player.name}` };
    const call = await asker({ model: player.model, reasoning: player.reasoning, ...playerPrompt(player, digest, text) });
    const answer = call.error ? {} : (jsonOf(call.answer) ?? {});
    const read = readPlayer(answer);
    const problems = [...(call.error ? [call.error] : []), ...(!call.error && !jsonOf(call.answer) ? ["the answer was not JSON"] : []), ...read.problems];
    write(join(callsDir, `${run}.player.json`), call);
    write(join(turnsDir, `${run}.player.json`), { turn, answer, problems, call: callSummary(call) });
    const ingested = await ingestPlayer(o.db, turn, answer);
    summary.turns++;
    summary.assertions += ingested.assertions;
    if (call.error) summary.failed++;
    o.onTurn?.({ run, actor: turn.actor, error: call.error, assertions: ingested.assertions, problems });

    // the judge only looks at a turn that has something in it
    if (!judge || call.error || read.answer.things.length === 0) return;
    const jturn: Turn = { ...turn, actor: `judge:${judge.name}` };
    const jcall = await asker({ model: judge.model, reasoning: judge.reasoning, ...judgePrompt(judge, digest, text, read.answer) });
    const janswer = jcall.error ? {} : (jsonOf(jcall.answer) ?? {});
    write(join(callsDir, `${run}.judge.${judge.name}.json`), jcall);
    const jingested = await ingestJudge(o.db, { ...jturn, judges: turn.actor }, answer, janswer);
    const jproblems = [...(jcall.error ? [jcall.error] : []), ...jingested.problems];
    write(join(turnsDir, `${run}.judge.${judge.name}.json`), {
      turn: jturn, judges: turn.actor, answer: janswer, problems: jproblems, call: callSummary(jcall),
    });
    summary.judged++;
    summary.assertions += jingested.assertions;
    if (jcall.error) summary.failed++;
    o.onTurn?.({ run, actor: jturn.actor, error: jcall.error, assertions: jingested.assertions, problems: jproblems });
  }, o.signal);
  summary.stopped = o.signal?.aborted ?? false;
  return summary;
}
