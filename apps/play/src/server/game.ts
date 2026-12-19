// A game as it is kept in games/<game>/: its goal, samples, players, judge, and the guides players
// are told. Node only.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bucket } from "@elm/onto-curate";
import type { Reasoning } from "./ask";

export interface Game {
  name: string;
  goal: string;
  samples: string[];
  players: string[];
  judge: string;
  repeats: number;
  /** the buckets the digest players see is made from */
  digest: Bucket[];
}

export interface Player {
  name: string;
  note: string;
  model: string;
  reasoning: Reasoning;
  guide: string;
  /** the guide's text, as this player is told it */
  guideText: string;
}

export interface Judge {
  name: string;
  note: string;
  model: string;
  reasoning: Reasoning;
  promptText: string;
}

const json = <T>(path: string): T => {
  if (!existsSync(path)) throw new Error(`no file ${path}`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
};
const text = (path: string): string => {
  if (!existsSync(path)) throw new Error(`no file ${path}`);
  return readFileSync(path, "utf8");
};

export function loadGame(games: string, name: string): Game {
  return { name, ...json<Omit<Game, "name">>(join(games, name, "game.json")) };
}

export function loadPlayer(games: string, game: string, name: string): Player {
  const p = json<Omit<Player, "name" | "guideText">>(join(games, game, "players", `${name}.json`));
  return { name, ...p, guideText: text(join(games, game, "guides", `${p.guide}.md`)) };
}

export function loadJudge(games: string, game: string, name: string): Judge {
  const j = json<Omit<Judge, "name" | "promptText"> & { prompt: string }>(join(games, game, "judges", `${name}.json`));
  return { name, note: j.note, model: j.model, reasoning: j.reasoning, promptText: text(join(games, game, "judges", j.prompt)) };
}

export const loadSample = (games: string, sample: string): string => text(join(games, "samples", sample));

/** What the player is sent: the guide with the digest in it, and the sample's text. */
export function playerPrompt(player: Player, digest: string, sample: string) {
  return { instructions: player.guideText.replace("{digest}", digest), text: `The text:\n\n${sample.trim()}` };
}

/** What the judge is sent: its prompt, then the sample, the digest the player saw, and the player's answer. */
export function judgePrompt(judge: Judge, digest: string, sample: string, answer: unknown) {
  return {
    instructions: judge.promptText,
    text: [
      `The text:\n\n${sample.trim()}`,
      `The ontology the player saw:\n\n${digest}`,
      `The player's answer:\n\n${JSON.stringify(answer, null, 2)}`,
    ].join("\n\n"),
  };
}
