// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acceptNode, decide, digest, ingestPlayer, moveKind, open, renameKind, replay, things, tree, type Db, type Opened } from "../src";
import { jsonlLog, readDecisions } from "../src/files";

let opened: Opened;
let db: Db;
const by = "person:me";
const turn = (actor: string, n: number) => ({ round: "r1", run: `r1-${actor}-${n}`, sample: "closet.txt", actor: `player:${actor}` });

// one player says bike, the other bicycle; one says tofu, the other firm tofu
async function play(target: Db) {
  await ingestPlayer(target, turn("a", 1), {
    things: [
      { ref: "t1", text: "my bike", kind: "bike", path: ["thing", "object", "vehicle", "bike"] },
      { ref: "t2", text: "firm tofu", kind: "tofu", path: ["thing", "object", "food", "tofu"], attrs: { brand: "X" } },
    ],
    kinds: [{ label: "bike", aliases: ["bicycle"] }],
  });
  await ingestPlayer(target, turn("b", 1), {
    things: [
      { ref: "t1", text: "the bicycle", kind: "bicycle", path: ["thing", "object", "vehicle", "bicycle"] },
      { ref: "t2", text: "extra firm tofu", kind: "firm tofu", path: ["thing", "object", "food", "tofu", "firm tofu"] },
    ],
  });
}

beforeEach(async () => {
  opened = await open();
  db = opened.db;
  await play(db);
  for (const k of ["bike", "bicycle", "tofu", "firm tofu"]) await acceptNode(db, k, { by });
});
afterEach(() => opened.close());

const kinds = async () => new Map((await tree(db, { buckets: ["canon"] })).map((n) => [n.id, n]));

describe("merges", () => {
  it("folds a kind into another when its alias is accepted, and unfolds it on reopen", async () => {
    await decide(db, { proposal: "kind_alias:bicycle=bike", action: "accept", by });
    const k = await kinds();
    expect(k.has("bicycle")).toBe(false);
    expect(k.get("bike")).toMatchObject({ direct: 2, aliases: ["bicycle"] });
    expect(k.get("vehicle")?.children).toEqual(["bike"]);
    await decide(db, { proposal: "kind_alias:bicycle=bike", action: "reopen", by });
    expect((await kinds()).get("bicycle")?.direct).toBe(1);
  });

  it("folds a split kind into its parent and gives its things the attribute", async () => {
    // the split comes from a judge in a real round; here a person proposes it the same way
    await decide(db, {
      proposal: "kind_to_attr:firm tofu=>tofu.texture=firm", action: "propose", by,
      row: { id: "kind_to_attr:firm tofu=>tofu.texture=firm", change: "kind_to_attr", slot: "split:firm tofu", subject: "firm tofu", object: "tofu", payload: { attr: "texture", value: "firm" } },
    });
    await decide(db, { proposal: "kind_to_attr:firm tofu=>tofu.texture=firm", action: "accept", by });
    const k = await kinds();
    expect(k.has("firm tofu")).toBe(false);
    expect(k.get("tofu")).toMatchObject({ direct: 2, children: [] });
    const rows = await things(db, { kind: "tofu" });
    expect(rows.map((r) => [r.text, r.attrs])).toEqual([
      ["extra firm tofu", { texture: "firm" }],
      ["firm tofu", { brand: "X" }],
    ]);
  });

  it("refuses a merge or a move that would make a loop", async () => {
    await decide(db, { proposal: "kind_alias:bicycle=bike", action: "accept", by });
    await ingestPlayer(db, turn("c", 1), { kinds: [{ label: "bike", aliases: [] }, { label: "bicycle", aliases: ["bike"] }] });
    await expect(decide(db, { proposal: "kind_alias:bike=bicycle", action: "accept", by })).rejects.toThrow(/already the same kind/);
    await expect(moveKind(db, "food", "tofu", { by })).rejects.toThrow(/would make a loop/);
  });
});

describe("a person's own changes", () => {
  it("moves a kind under another parent", async () => {
    await moveKind(db, "tofu", "vehicle", { by });
    expect((await kinds()).get("tofu")?.parent).toBe("vehicle");
    await expect(moveKind(db, "tofu", "spaceship", { by })).rejects.toThrow(/no kind spaceship/);
  });

  it("renames a kind, keeping the old name as an alias and its things and children", async () => {
    await renameKind(db, "bike", "Bicycles", { by });
    const k = await kinds();
    expect(k.has("bike")).toBe(false);
    expect(k.get("bicycle")).toMatchObject({ parent: "vehicle" });
    expect(k.get("bicycle")?.aliases).toContain("bike");
    expect(k.get("bicycle")?.direct).toBe(2);
  });

  it("survives a rebuild: the log holds the proposals before the decisions that accept them", async () => {
    const dir = mkdtempSync(join(tmpdir(), "onto-merge-"));
    const log = jsonlLog(join(dir, "decisions.jsonl"));
    try {
      const fresh = await open();
      await play(fresh.db);
      for (const k of ["bike", "tofu"]) await acceptNode(fresh.db, k, { by }, log);
      await moveKind(fresh.db, "tofu", "vehicle", { by }, log);
      await renameKind(fresh.db, "bike", "cycle", { by }, log);
      const before = await digest(fresh.db, { buckets: ["canon"] });
      await fresh.close();

      const again = await open();
      await play(again.db);
      const records = readDecisions(join(dir, "decisions.jsonl"));
      expect(await replay(again.db, records)).toBe(records.length);
      expect(await digest(again.db, { buckets: ["canon"] })).toBe(before);
      await again.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
