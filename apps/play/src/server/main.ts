// The lab's server: onto-curate's routes over the lab's database, and the lab's own files (rounds,
// turns, samples). `pnpm dev` runs it beside Vite, which sends /api here.
import { serve } from "@hono/node-server";
import { resolve } from "node:path";
import { ontoRoutes } from "@elm/onto-curate/routes";
import { Hono } from "hono";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PATHS, decisionLog, openStore } from "./store";
import { loadGame, loadJudge, loadPlayer } from "./game";
import { company } from "./ask";
import { plan, playRound, type Plan } from "./round";

// keys for the model calls, from .env at the repo root
try {
  process.loadEnvFile(resolve(import.meta.dirname, "../../../../.env"));
} catch {
  // no .env: keys may already be in the environment
}

const PORT = Number(process.env.PLAY_PORT ?? 8787);
const opened = await openStore();

const app = new Hono();
app.route("/api/onto", ontoRoutes({ db: () => opened.db, log: decisionLog(PATHS, () => opened.db) }));

interface TurnFile {
  turn: { run: string; actor: string; sample: string };
  answer: { things?: unknown[] };
  problems: string[];
  call: { model: string; error: string; seconds: number; inputTokens: number | null; outputTokens: number | null };
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

/** Every round, newest first, as round.json has it (without the players' guides). */
app.get("/api/play/rounds", (c) => {
  if (!existsSync(PATHS.rounds)) return c.json([]);
  const rounds = readdirSync(PATHS.rounds)
    .filter((id) => existsSync(join(PATHS.rounds, id, "round.json")))
    .sort()
    .reverse()
    .map((id) => {
      const r = readJson<{ samples: string[]; repeats: number; players: { name: string }[]; judge?: { name: string } }>(
        join(PATHS.rounds, id, "round.json"),
      );
      return { id, samples: r.samples, repeats: r.repeats, players: r.players.map((p) => p.name), judge: r.judge?.name ?? null };
    });
  return c.json(rounds);
});

/** One round's turns, as a summary each: who, which sample, how many things, what went wrong. */
app.get("/api/play/rounds/:id", (c) => {
  const dir = join(PATHS.rounds, c.req.param("id"), "turns");
  if (!existsSync(dir)) return c.json({ error: "no such round" }, 404);
  const turns = readdirSync(dir)
    .sort()
    .map((name) => readJson<TurnFile>(join(dir, name)))
    .map((t) => ({
      run: t.turn.run, actor: t.turn.actor, sample: t.turn.sample, things: Array.isArray(t.answer.things) ? t.answer.things.length : 0,
      problems: t.problems, error: t.call.error, model: t.call.model, seconds: t.call.seconds,
      tokens: (t.call.inputTokens ?? 0) + (t.call.outputTokens ?? 0),
    }));
  return c.json(turns);
});

app.get("/api/play/samples/:name", (c) => {
  const path = join(PATHS.games, "samples", c.req.param("name"));
  if (!existsSync(path)) return c.json({ error: "no such sample" }, 404);
  return c.text(readFileSync(path, "utf8"));
});

// --- playing a round from the browser: one at a time, followed by polling /api/play/running ---

interface Running {
  id: string;
  planned: number;
  judgeTurns: number;
  turns: number;
  judged: number;
  failed: number;
  done: boolean;
  stopped: boolean;
  error: string;
}
let running: Running | null = null;
let stopper: AbortController | null = null;

interface RoundAsk {
  players?: string[];
  samples?: string[];
  repeats?: number;
  judge?: boolean;
}

/** The game's setup and everything it could play with: for the new-round form. */
app.get("/api/play/game", (c) => {
  const game = loadGame(PATHS.games, "ontology");
  const names = (dir: string, ext: string) =>
    existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort() : [];
  const played = new Set<string>();
  if (existsSync(PATHS.rounds))
    for (const id of readdirSync(PATHS.rounds)) {
      const file = join(PATHS.rounds, id, "round.json");
      if (existsSync(file)) for (const p of readJson<{ players: { name: string }[] }>(file).players) played.add(p.name);
    }
  const players = names(join(PATHS.games, game.name, "players"), ".json").map((name) => {
    const p = loadPlayer(PATHS.games, game.name, name);
    return { name, model: p.model, reasoning: p.reasoning, note: p.note, guide: p.guide, played: played.has(name) };
  });
  const judge = loadJudge(PATHS.games, game.name, game.judge);
  const samples = readdirSync(join(PATHS.games, "samples")).sort();
  return c.json({ game, players, samples, judge: { name: judge.name, model: judge.model, reasoning: judge.reasoning, note: judge.note } });
});

// what a turn has cost before, per player or judge name, from every round's files; a guess when there is none
function averages(): Map<string, { tokens: number; seconds: number }> {
  const sum = new Map<string, { tokens: number; seconds: number; n: number }>();
  if (!existsSync(PATHS.rounds)) return new Map();
  for (const id of readdirSync(PATHS.rounds)) {
    const dir = join(PATHS.rounds, id, "turns");
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      const t = readJson<TurnFile>(join(dir, f));
      if (t.call.error) continue;
      const name = t.turn.actor.replace(/^(player|judge):/, "");
      const s = sum.get(name) ?? { tokens: 0, seconds: 0, n: 0 };
      sum.set(name, { tokens: s.tokens + (t.call.inputTokens ?? 0) + (t.call.outputTokens ?? 0), seconds: s.seconds + t.call.seconds, n: s.n + 1 });
    }
  }
  return new Map([...sum].map(([k, s]) => [k, { tokens: s.tokens / s.n, seconds: s.seconds / s.n }]));
}
const GUESS = { player: { tokens: 2500, seconds: 10 }, judge: { tokens: 2800, seconds: 6 } };
const LANES = 3;

// a round whose models have no key would only fail turn after turn: say so before it starts
function missingKeys(p: Plan): string | null {
  const game = loadGame(PATHS.games, p.game);
  const models = [
    ...p.players.map((n) => loadPlayer(PATHS.games, game.name, n).model),
    ...(p.judge ? [loadJudge(PATHS.games, game.name, p.judge).model] : []),
  ];
  const need = [...new Set(models.map((m) => (company(m) === "anthropic" ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY")))];
  const missing = need.filter((k) => !process.env[k]);
  return missing.length ? `no ${missing.join(" or ")} in the environment: put it in .env at the repo root and restart pnpm dev` : null;
}

function estimate(p: Plan) {
  const avg = averages();
  const perPlayer = p.players.map((name) => avg.get(name) ?? GUESS.player);
  const judge = (p.judge && avg.get(p.judge)) || GUESS.judge;
  const each = p.samples.length * p.repeats;
  const tokens = perPlayer.reduce((s, a) => s + a.tokens * each, 0) + (p.judge ? judge.tokens * p.judgeTurns : 0);
  const seconds = (perPlayer.reduce((s, a) => s + a.seconds * each, 0) + (p.judge ? judge.seconds * p.judgeTurns : 0)) / LANES;
  return {
    ...p, tokens: Math.round(tokens), seconds: Math.round(seconds),
    guessed: p.players.some((n) => !avg.has(n)) || (!!p.judge && !avg.has(p.judge)),
    ...(missingKeys(p) ? { error: missingKeys(p) } : {}),
  };
}

app.post("/api/play/estimate", async (c) => {
  try {
    return c.json(estimate(plan(await c.req.json<RoundAsk>())));
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});

app.post("/api/play/rounds", async (c) => {
  if (running && !running.done) return c.json({ error: `round ${running.id} is still playing` }, 409);
  const ask = await c.req.json<RoundAsk>();
  let p: Plan;
  try {
    p = plan(ask);
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
  const keys = missingKeys(p);
  if (keys) return c.json({ error: keys }, 400);
  const id = new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "");
  if (existsSync(join(PATHS.rounds, id))) return c.json({ error: `a round ${id} already exists: wait a minute` }, 409);
  stopper = new AbortController();
  const state: Running = { id, planned: p.turns, judgeTurns: p.judgeTurns, turns: 0, judged: 0, failed: 0, done: false, stopped: false, error: "" };
  running = state;
  void playRound({
    db: opened.db, id, players: ask.players, samples: ask.samples, repeats: ask.repeats, judge: ask.judge, signal: stopper.signal,
    onTurn: (e) => {
      if (e.actor.startsWith("judge:")) state.judged++;
      else state.turns++;
      if (e.error) state.failed++;
    },
  }).then(
    (summary) => Object.assign(state, { done: true, stopped: summary.stopped }),
    (error: unknown) => Object.assign(state, { done: true, error: error instanceof Error ? error.message : String(error) }),
  );
  return c.json({ id });
});

app.get("/api/play/running", (c) => c.json(running));

app.post("/api/play/running/stop", (c) => {
  stopper?.abort();
  return c.json(running);
});

const server = serve({ fetch: app.fetch, port: PORT }, () => console.log(`play server on http://localhost:${PORT}`));

// close the database cleanly, so its lock goes with it; a round still playing stops first
const stop = async () => {
  stopper?.abort();
  server.close();
  await opened.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
