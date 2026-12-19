// Node only: never imported by the web app. Where the lab keeps the ontology game's files, and how it
// rebuilds the database from them. The turn files are the truth; the database is a fast index over them.
//
//   games/<game>/                                      the game, its players, judges and guides (in git)
//   games/samples/                                     the samples (in git)
//   work/rounds/<round>/round.json                     who played, with what, and the digest they saw
//   work/rounds/<round>/turns/<run>.player.json        { turn, answer, problems, call }
//   work/rounds/<round>/turns/<run>.judge.<name>.json  { turn, judges, answer, problems, call }
//   work/rounds/<round>/calls/                         every call in full: what was sent, what came back
//   work/onto/                                         the PGlite database
//   data/onto/decisions.jsonl                          a person's decisions, in git (at the repo root)
import { SchemaChanged, ingestJudge, ingestPlayer, open, replay, type Db, type Turn } from "@elm/onto-curate";
import { jsonlLog, readDecisions } from "@elm/onto-curate/files";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export interface Paths {
  games: string;
  rounds: string;
  db: string;
  decisions: string;
}

const APP = resolve(import.meta.dirname, "../..");
export const PATHS: Paths = {
  games: join(APP, "games"),
  rounds: join(APP, "work/rounds"),
  db: join(APP, "work/onto"),
  decisions: resolve(APP, "../../data/onto/decisions.jsonl"),
};

export const decisionLog = (paths: Paths = PATHS) => jsonlLog(paths.decisions);

interface PlayerFile { turn: Turn; answer: unknown }
interface JudgeFile { turn: Turn; judges: string; answer: unknown }

function turnFiles(paths: Paths): { players: PlayerFile[]; judges: JudgeFile[] } {
  const players: PlayerFile[] = [];
  const judges: JudgeFile[] = [];
  if (!existsSync(paths.rounds)) return { players, judges };
  for (const round of readdirSync(paths.rounds).sort()) {
    const dir = join(paths.rounds, round, "turns");
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      const data = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (name.endsWith(".player.json")) players.push(data);
      else if (name.includes(".judge.")) judges.push(data);
    }
  }
  return { players, judges };
}

/** Read every turn file in, players before judges. Safe to run again: read turns are skipped. */
export async function ingestAll(db: Db, paths: Paths = PATHS) {
  const { players, judges } = turnFiles(paths);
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

// PGlite makes its own folder, but not the folders above it: on a fresh clone work/ is not there yet.
// PGlite also allows one process per database, so a lock file says who has it open: the dev server,
// or a terminal command. A lock left by a process that is gone is taken over.
async function openAt(paths: Paths) {
  mkdirSync(dirname(paths.db), { recursive: true });
  const lock = `${paths.db}.lock`;
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, "utf8"));
    if (pid && pid !== process.pid && alive(pid))
      throw new Error(`the database is open in another process (pid ${pid}), likely \`pnpm dev\`: use the browser, or stop it first`);
  }
  writeFileSync(lock, String(process.pid));
  const opened = await open(paths.db);
  return {
    ...opened,
    close: async () => {
      await opened.close();
      rmSync(lock, { force: true });
    },
  };
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Delete the database and build it again from the turn files and the decisions log. */
export async function reset(paths: Paths = PATHS) {
  rmSync(paths.db, { recursive: true, force: true });
  const opened = await openAt(paths);
  const counts = await ingestAll(opened.db, paths);
  counts.decisions = await replay(opened.db, readDecisions(paths.decisions));
  return { opened, counts };
}

/** The database, opened on its folder. When schema.ts has changed, it is rebuilt from files first. */
export async function openStore(paths: Paths = PATHS) {
  try {
    return await openAt(paths);
  } catch (error) {
    if (!(error instanceof SchemaChanged)) throw error;
    return (await reset(paths)).opened;
  }
}
