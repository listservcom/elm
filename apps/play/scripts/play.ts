// pnpm play <command>: run the ontology game from a terminal.
//
//   round [--repeats n] [--players a,b] [--samples x.txt,y.txt] [--no-judge]
//                         play a round: every player plays every sample, the judge marks each turn
//   prompt <player> <sample>
//                         print what a player would be sent, without sending it
//
// Keys are read from .env at the repo root: OPENAI_API_KEY, ANTHROPIC_API_KEY.
import { digest } from "@elm/onto-curate";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadGame, loadPlayer, loadSample, playerPrompt } from "../src/server/game";
import { playRound } from "../src/server/round";
import { PATHS, openStore } from "../src/server/store";

try {
  process.loadEnvFile(resolve(import.meta.dirname, "../../../.env"));
} catch {
  // no .env: keys may already be in the environment
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    repeats: { type: "string" },
    players: { type: "string" },
    samples: { type: "string" },
    "no-judge": { type: "boolean" },
  },
});
const [command, ...rest] = positionals;
const list = (s?: string) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : undefined);

const { db, close } = await openStore();
try {
  if (command === "round") {
    const started = Date.now();
    const summary = await playRound({
      db,
      repeats: values.repeats ? Number(values.repeats) : undefined,
      players: list(values.players),
      samples: list(values.samples),
      judge: !values["no-judge"],
      onTurn: (e) =>
        console.log(`${e.error ? "failed " : "       "}${e.run}  ${e.actor}  ${e.error || `${e.assertions} assertions`}${e.problems.length && !e.error ? `  (${e.problems.length} problems)` : ""}`),
    });
    console.log(
      `\nround ${summary.id}: ${summary.turns} turns, ${summary.judged} judged, ${summary.failed} failed, ${summary.assertions} assertions, ${Math.round((Date.now() - started) / 1000)}s`,
    );
    console.log("next: pnpm onto proposals, pnpm onto tree");
  } else if (command === "prompt" && rest[0] && rest[1]) {
    const game = loadGame(PATHS.games, "ontology");
    const p = playerPrompt(loadPlayer(PATHS.games, game.name, rest[0]), await digest(db, { buckets: game.digest }), loadSample(PATHS.games, rest[1]));
    console.log(`--- instructions ---\n${p.instructions}\n--- text ---\n${p.text}`);
  } else {
    console.log("commands: round [--repeats n] [--players a,b] [--samples x,y] [--no-judge] | prompt <player> <sample>");
  }
} finally {
  await close();
}
