// Node only: never imported by the web app. Where the lab keeps the ontology game's files, and how it rebuilds the database from them.
// The turn files are the truth; the database is a fast index over them.
//
//   work/rounds/<round>/turns/<run>.player.json        { turn, answer }
//   work/rounds/<round>/turns/<run>.judge.<name>.json  { turn, judges, answer }
//   work/onto/                                         the PGlite database
//   data/onto/decisions.jsonl                          a person's decisions, in git (at the repo root)
import { SchemaChanged, ingestJudge, ingestPlayer, open, replay, type Db, type Turn } from "@elm/onto-curate";
import { jsonlLog, readDecisions } from "@elm/onto-curate/files";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const APP = resolve(import.meta.dirname, "../..");
export const PATHS = {
  rounds: join(APP, "work/rounds"),
  db: join(APP, "work/onto"),
  decisions: resolve(APP, "../../data/onto/decisions.jsonl"),
};

export const decisionLog = () => jsonlLog(PATHS.decisions);

interface PlayerFile { turn: Turn; answer: unknown }
interface JudgeFile { turn: Turn; judges: string; answer: unknown }

function turnFiles(): { players: PlayerFile[]; judges: JudgeFile[] } {
  const players: PlayerFile[] = [];
  const judges: JudgeFile[] = [];
  if (!existsSync(PATHS.rounds)) return { players, judges };
  for (const round of readdirSync(PATHS.rounds).sort()) {
    const dir = join(PATHS.rounds, round, "turns");
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      const data = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (name.endsWith(".player.json")) players.push(data);
      else if (name.includes(".judge.")) judges.push(data);
    }
  }
  return { players, judges };
}

/** Read every turn file in, players before judges, then replay the decisions. Safe to run again. */
export async function ingestAll(db: Db): Promise<{ players: number; judges: number; decisions: number; problems: string[] }> {
  const { players, judges } = turnFiles();
  const byRun = new Map(players.map((p) => [`${p.turn.run}|${p.turn.actor}`, p.answer]));
  const problems: string[] = [];
  for (const p of players) problems.push(...(await ingestPlayer(db, p.turn, p.answer)).problems.map((m) => `${p.turn.run}: ${m}`));
  for (const j of judges) {
    const theirs = byRun.get(`${j.turn.run}|${j.judges}`);
    if (theirs === undefined) {
      problems.push(`${j.turn.run}: judged a turn that has no player file`);
      continue;
    }
    problems.push(...(await ingestJudge(db, { ...j.turn, judges: j.judges }, theirs, j.answer)).problems.map((m) => `${j.turn.run}: ${m}`));
  }
  return { players: players.length, judges: judges.length, decisions: 0, problems };
}

/** The database, opened on its folder. When schema.ts has changed, it is rebuilt from files first. */
export async function openStore() {
  try {
    return await open(PATHS.db);
  } catch (error) {
    if (!(error instanceof SchemaChanged)) throw error;
    return (await reset()).opened;
  }
}

/** Delete the database and build it again from the turn files and the decisions log. */
export async function reset() {
  rmSync(PATHS.db, { recursive: true, force: true });
  const opened = await open(PATHS.db);
  const counts = await ingestAll(opened.db);
  counts.decisions = await replay(opened.db, readDecisions(PATHS.decisions));
  return { opened, counts };
}
