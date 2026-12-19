// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  acceptNode, chain, decide, decideMany, digest, ingestJudge, ingestPlayer, kindId, open, proposals, replay, things,
  tree, undoBatch, wilson, SchemaChanged, type Db, type Opened,
} from "../src";
import { sql } from "drizzle-orm";
import { jsonlLog, readDecisions } from "../src/files";

// a player names the tofu on a receipt line, under soy food, or under protein food
const tofu = (parent: string, extra: Record<string, unknown> = {}) => ({
  things: [
    {
      ref: "t1", text: "BRAND X EX FIRM TOFU 14OZ", kind: "Tofu", path: ["thing", "object", "food", parent, "tofu"],
      attrs: { brand: "Brand X", texture: "extra firm" }, why: "a block of tofu",
    },
  ],
  kinds: [{ label: parent, parent: "food", level: "superordinate", aliases: [] }],
  rethink: [],
  ...extra,
});

let opened: Opened;
let db: Db;
beforeEach(async () => {
  opened = await open();
  db = opened.db;
});
afterEach(() => opened.close());

const turn = (player: string, round: string, n = 1) => ({
  round, run: `${round}-${player}-${n}`, sample: "receipt.jpg", actor: `player:${player}`,
});

async function play() {
  for (const round of ["r1", "r2"]) {
    await ingestPlayer(db, turn("a", round), tofu("soy foods"));
    await ingestPlayer(db, turn("b", round), tofu("Soy Food"));
    await ingestPlayer(db, turn("c", round), tofu("protein food"));
  }
}

describe("normalize", () => {
  it("makes labels kind ids", () => {
    expect(kindId(" Soy Foods ")).toBe("soy food");
    expect(kindId("Berries")).toBe("berry");
    expect(kindId("boxes")).toBe("box");
    expect(kindId("glasses")).toBe("glasses");
    expect(kindId("Bat (Animal)")).toBe("bat (animal)");
    expect(kindId("knives")).toBe("knife");
  });

  it("chains a path from thing down to the kind", () => {
    expect(chain(["object", "food", "tofu", "firm tofu"], "tofu")).toEqual(["thing", "object", "food", "tofu"]);
    expect(chain([], "tofu")).toEqual(["thing", "tofu"]);
    expect(chain(["food", "thing", "tofu"], "tofu")).toEqual(["thing", "food", "tofu"]);
  });
});

describe("ingest", () => {
  it("lands the same claim from anyone on one proposal", async () => {
    await play();
    const [soy] = await proposals(db, { subject: "soy food", change: ["kind_is_a"] });
    expect(soy?.id).toBe("kind_is_a:soy food>food");
    const [link] = (await proposals(db, { change: ["kind_is_a"] })).filter((p) => p.id === "kind_is_a:tofu>soy food");
    expect(link?.support).toMatchObject({ for: 4, players: 2, rounds: 2, samples: 1 });
    expect(link?.rivals.map((r) => r.id)).toEqual(["kind_is_a:tofu>protein food"]);
  });

  it("changes nothing when a turn is read twice", async () => {
    await play();
    const before = (await proposals(db)).map((p) => [p.id, p.support.for]);
    const again = await ingestPlayer(db, turn("a", "r1"), tofu("soy foods"));
    expect(again.skipped).toBe(true);
    expect((await proposals(db)).map((p) => [p.id, p.support.for])).toEqual(before);
  });

  it("keeps a malformed thing out, and says so", async () => {
    const r = await ingestPlayer(db, turn("a", "r1"), { things: [{ text: "milk" }, { text: "tofu", kind: "tofu" }] });
    expect(r.problems).toEqual(["thing 0: a thing needs text and kind"]);
    expect((await things(db)).map((t) => t.text)).toEqual(["tofu"]);
  });

  it("counts a judge's better path against the player's and for its own", async () => {
    await ingestPlayer(db, turn("c", "r1"), tofu("protein food"));
    await ingestJudge(
      db,
      { ...turn("plain", "r1"), run: "r1-c-1", actor: "judge:plain", judges: "player:c" },
      tofu("protein food"),
      {
        things: [
          {
            ref: "t1", found: "signal", named: { mark: "agree" },
            placed: { mark: "better", path: ["thing", "object", "food", "soy food", "tofu"], why: "tofu is made from soy" },
          },
        ],
      },
    );
    const all = await proposals(db);
    const get = (id: string) => all.find((p) => p.id === id)!;
    expect(get("kind_is_a:tofu>protein food").support).toMatchObject({ for: 1, judgeAgainst: 1 });
    expect(get("kind_is_a:tofu>soy food").support).toMatchObject({ judgeFor: 1, players: 0 });
    expect(get("kind_is_a:food>object").support).toMatchObject({ for: 2, judgeFor: 1 });
    expect(get("kind_is_a:tofu>protein food").disputed).toBe(true);
  });
});

describe("judge splits", () => {
  it("proposes a split only when the player's kind is not already the parent", async () => {
    const player = {
      things: [
        { ref: "t1", text: "the cordless drill", kind: "drill", path: ["thing", "object", "tool", "drill"], attrs: { power: "cordless" } },
        { ref: "t2", text: "firm tofu", kind: "firm tofu", path: ["thing", "object", "food", "tofu", "firm tofu"] },
      ],
    };
    await ingestPlayer(db, turn("a", "r1"), player);
    await ingestJudge(db, { ...turn("plain", "r1"), run: "r1-a-1", actor: "judge:plain", judges: "player:a" }, player, {
      things: [
        { ref: "t1", found: "signal", split: { mark: "better", kind: "drill", attr: "power", value: "cordless" } },
        { ref: "t2", found: "signal", split: { mark: "better", kind: "tofu", attr: "texture", value: "firm" } },
      ],
    });
    const splits = (await proposals(db, { change: ["kind_to_attr"] })).map((p) => p.id);
    expect(splits).toEqual(["kind_to_attr:firm tofu=>tofu.texture=firm"]);
  });
});

describe("support", () => {
  it("gives a lower bound that grows with evidence", () => {
    expect(wilson(9, 9)).toBeCloseTo(0.7, 1);
    expect(wilson(18, 18)).toBeGreaterThan(0.8);
    expect(wilson(0, 0)).toBe(0);
  });
});

describe("decisions", () => {
  it("accepts one proposal per slot, and puts the one before it back", async () => {
    await play();
    await decide(db, { proposal: "kind_is_a:tofu>protein food", action: "accept", by: "person:me" });
    await decide(db, { proposal: "kind_is_a:tofu>soy food", action: "accept", by: "person:me" });
    const all = await proposals(db, { change: ["kind_is_a"] });
    expect(all.find((p) => p.id === "kind_is_a:tofu>soy food")?.bucket).toBe("canon");
    expect(all.find((p) => p.id === "kind_is_a:tofu>protein food")?.status).toBe("proposed");
  });

  it("accepts a node with its path up to canon, and undoes it as one batch", async () => {
    await play();
    const made = await acceptNode(db, "tofu", { by: "person:me", batch: "b1" });
    expect(made.map((d) => d.proposal)).toEqual([
      "kind:tofu", "kind_is_a:tofu>soy food", "kind:soy food", "kind_is_a:soy food>food", "kind:food",
      "kind_is_a:food>object", "kind:object", "kind_is_a:object>thing",
    ]);
    const canon = await tree(db, { buckets: ["canon"] });
    expect(canon.map((n) => [n.id, n.parent])).toEqual([
      ["food", "object"], ["object", "thing"], ["soy food", "food"], ["thing", null], ["tofu", "soy food"],
    ]);
    await undoBatch(db, "b1", "person:me");
    expect((await tree(db, { buckets: ["canon"] })).map((n) => n.id)).toEqual(["thing"]);
  });

  it("rebuilds the same canon from the turns and the log", async () => {
    const dir = mkdtempSync(join(tmpdir(), "onto-"));
    const logPath = join(dir, "decisions.jsonl");
    try {
      await play();
      await acceptNode(db, "tofu", { by: "person:me" }, jsonlLog(logPath));
      const before = await digest(db, { buckets: ["canon"] });

      const fresh = await open();
      await (async (db2: Db) => {
        for (const round of ["r1", "r2"]) {
          await ingestPlayer(db2, turn("a", round), tofu("soy foods"));
          await ingestPlayer(db2, turn("b", round), tofu("Soy Food"));
          await ingestPlayer(db2, turn("c", round), tofu("protein food"));
        }
        expect(await replay(db2, readDecisions(logPath))).toBe(8);
        expect(await digest(db2, { buckets: ["canon"] })).toBe(before);
      })(fresh.db);
      await fresh.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("open", () => {
  it("opens a database on disk again, and refuses one made with another schema", async () => {
    const dir = mkdtempSync(join(tmpdir(), "onto-db-"));
    try {
      const first = await open(dir);
      await ingestPlayer(first.db, turn("a", "r1"), tofu("soy food"));
      await first.close();
      const second = await open(dir);
      expect((await things(second.db)).length).toBe(1);
      await second.db.execute(sql`update _schema set fingerprint = 'old'`);
      await second.close();
      await expect(open(dir)).rejects.toBeInstanceOf(SchemaChanged);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("views", () => {
  it("counts things directly and down the tree", async () => {
    await play();
    await acceptNode(db, "tofu", { by: "person:me" });
    const canon = new Map((await tree(db, { buckets: ["canon"] })).map((n) => [n.id, n]));
    expect(canon.get("tofu")).toMatchObject({ direct: 1, total: 1 });
    expect(canon.get("food")).toMatchObject({ direct: 0, total: 1 });
    expect(canon.get("thing")?.total).toBe(1);
  });

  it("lists things under a kind, with their most common attributes", async () => {
    await play();
    const rows = await things(db, { kind: "food", inherited: true });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "tofu", attrs: { brand: "Brand X", texture: "extra firm" } });
  });

  it("writes the digest short", async () => {
    await play();
    await acceptNode(db, "tofu", { by: "person:me" });
    await decideMany(db, ["kind:protein food", "kind_is_a:protein food>food"], { action: "accept", by: "person:me" });
    expect(await digest(db, { buckets: ["canon"] })).toBe(
      ["thing", "  object", "    food", "      protein food", "      soy food: tofu"].join("\n"),
    );
  });
});
