// The lab's server: onto-curate's routes over the lab's database, and the lab's own files (rounds,
// turns, samples). `pnpm dev` runs it beside Vite, which sends /api here.
import { serve } from "@hono/node-server";
import { ontoRoutes } from "@elm/onto-curate/routes";
import { Hono } from "hono";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PATHS, decisionLog, openStore } from "./store";

const PORT = Number(process.env.PLAY_PORT ?? 8787);
const opened = await openStore();

const app = new Hono();
app.route("/api/onto", ontoRoutes({ db: () => opened.db, log: decisionLog() }));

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

const server = serve({ fetch: app.fetch, port: PORT }, () => console.log(`play server on http://localhost:${PORT}`));

// close the database cleanly, so its lock goes with it
const stop = async () => {
  server.close();
  await opened.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
