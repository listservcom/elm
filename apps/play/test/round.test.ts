// @vitest-environment node
// A whole round with a scripted model: the turns are written as files, read into the database,
// judged, and the same canon comes back after a rebuild from the files alone.
import { proposals, tree, type Db, type Opened } from "@elm/onto-curate";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Ask, Asker, Call } from "../src/server/ask";
import { jsonOf } from "../src/server/ask";
import { playRound } from "../src/server/round";
import { openStore, reset, type Paths } from "../src/server/store";

const GAMES = resolve(import.meta.dirname, "../games");

let dir: string;
let paths: Paths;
let opened: Opened;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "play-"));
  cpSync(GAMES, join(dir, "games"), { recursive: true });
  // the database two folders down, as in a fresh clone where work/ does not exist yet
  paths = { games: join(dir, "games"), rounds: join(dir, "rounds"), db: join(dir, "work", "onto"), decisions: join(dir, "decisions.jsonl"),
    canon: join(dir, "canon.json"), releases: join(dir, "releases") };
  opened = await openStore(paths);
  db = opened.db;
});
afterEach(async () => {
  await opened.close().catch(() => {});
  rmSync(dir, { recursive: true, force: true });
});

// a player that names tofu under soy food (or, for the player without reasoning, protein food), and a judge
// that moves protein food's tofu to soy food
const scripted: Asker = async (a: Ask): Promise<Call> => {
  const judging = a.text.includes("The player's answer:");
  const parent = a.reasoning === "none" ? "protein food" : "soy food";
  const answer = judging
    ? {
        things: [
          {
            ref: "t1", found: "signal", named: { mark: "agree" },
            placed: a.text.includes("protein food")
              ? { mark: "better", path: ["thing", "object", "food", "soy food", "tofu"], why: "made from soy" }
              : { mark: "agree" },
          },
        ],
        missed: [],
        rethink: [],
      }
    : {
        things: [{ ref: "t1", text: "EX FIRM TOFU 14OZ", kind: "tofu", path: ["thing", "object", "food", parent, "tofu"], attrs: { texture: "extra firm" } }],
        kinds: [{ label: parent, parent: "food", aliases: [] }],
        rethink: [],
      };
  return { ...a, answer: "Here it is:\n" + JSON.stringify(answer), error: "", inputTokens: 100, outputTokens: 50, seconds: 0.01 };
};

describe("a round", () => {
  it("plays, judges, writes files, and rebuilds to the same tree", async () => {
    const summary = await playRound({ db, paths, id: "r0", samples: ["receipt.txt"], repeats: 2, asker: scripted });
    expect(summary).toMatchObject({ turns: 4, judged: 4, failed: 0 });

    const turns = readdirSync(join(paths.rounds, "r0", "turns")).sort();
    expect(turns).toHaveLength(8);
    expect(turns[0]).toBe("r0-plain-0.0-receipt-1.judge.plain-0.1.json");

    const link = (await proposals(db)).find((p) => p.id === "kind_is_a:tofu>soy food")!;
    expect(link.support).toMatchObject({ for: 6, players: 1, judgeFor: 4 });

    const before = (await tree(db)).map((n) => [n.id, n.parent, n.total]);
    await opened.close();
    const rebuilt = await reset(paths);
    opened = rebuilt.opened;
    expect(rebuilt.counts).toMatchObject({ players: 4, judges: 4 });
    expect((await tree(opened.db)).map((n) => [n.id, n.parent, n.total])).toEqual(before);
  });

  it("shows players the digest of the round's start, and keeps it with the round", async () => {
    await playRound({ db, paths, id: "r0", samples: ["receipt.txt"], repeats: 1, judge: false, asker: scripted });
    const round = JSON.parse(readFileSync(join(paths.rounds, "r0", "round.json"), "utf8"));
    expect(round.digest).toBe("thing");
    const call = JSON.parse(readFileSync(join(paths.rounds, "r0", "calls", "r0-plain-0.0-receipt-1.player.json"), "utf8"));
    expect(call.instructions).toContain("## The ontology so far\n\nthing\n");
    expect(call.text).toContain("EX FIRM TOFU 14OZ");
  });

  it("keeps a failed call as a turn with its error, and does not judge it", async () => {
    const failing: Asker = async (a) => ({ ...a, answer: "", error: "rate limited", inputTokens: null, outputTokens: null, seconds: 0 });
    const summary = await playRound({ db, paths, id: "r0", samples: ["receipt.txt"], repeats: 1, players: ["plain-0.0"], asker: failing });
    expect(summary).toMatchObject({ turns: 1, judged: 0, failed: 1 });
    const turn = JSON.parse(readFileSync(join(paths.rounds, "r0", "turns", "r0-plain-0.0-receipt-1.player.json"), "utf8"));
    expect(turn.problems).toEqual(["rate limited"]);
  });

  it("plays a second round with the same players and judge", async () => {
    await playRound({ db, paths, id: "r0", samples: ["receipt.txt"], repeats: 1, asker: scripted });
    const again = await playRound({ db, paths, id: "r1", samples: ["receipt.txt"], repeats: 1, asker: scripted });
    expect(again).toMatchObject({ turns: 2, judged: 2 });
  });

  it("refuses to play a version that changed after it played", async () => {
    await playRound({ db, paths, id: "r0", samples: ["receipt.txt"], repeats: 1, players: ["plain-0.0"], judge: false, asker: scripted });
    const file = join(paths.games, "ontology", "players", "plain-0.0.json");
    writeFileSync(file, readFileSync(file, "utf8").replace('"low"', '"high"'));
    await expect(
      playRound({ db, paths, id: "r1", samples: ["receipt.txt"], repeats: 1, players: ["plain-0.0"], judge: false, asker: scripted }),
    ).rejects.toThrow(/plain-0.0 played in r0 and has changed since: make a new version \(like plain-0.1\)/);
  });
});

describe("stopping a round", () => {
  it("starts no turn after a stop", async () => {
    const stop = new AbortController();
    let asked = 0;
    const slow: Asker = async (a) => {
      asked++;
      if (asked === 1) stop.abort();
      return scripted(a);
    };
    const summary = await playRound({ db, paths, id: "r0", repeats: 2, judge: false, concurrency: 1, asker: slow, signal: stop.signal });
    expect(summary).toMatchObject({ turns: 1, stopped: true });
  });
});

describe("jsonOf", () => {
  it("finds the object in an answer with words around it", () => {
    expect(jsonOf('{"a":1}')).toEqual({ a: 1 });
    expect(jsonOf('Sure:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonOf("no json here")).toBeUndefined();
  });
});
