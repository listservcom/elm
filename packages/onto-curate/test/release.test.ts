// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acceptNode, canon, compareVersions, decide, ingestPlayer, open, release, type Db, type Opened } from "../src";

let opened: Opened;
let db: Db;
const by = "person:me";
const turn = (actor: string) => ({ round: "r1", run: `r1-${actor}`, sample: "pantry.txt", actor: `player:${actor}` });

beforeEach(async () => {
  opened = await open();
  db = opened.db;
  for (const actor of ["a", "b"])
    await ingestPlayer(db, turn(actor), {
      things: [
        { ref: "t1", text: "extra firm tofu", kind: "tofu", path: ["thing", "object", "food", "tofu"], attrs: { texture: "extra firm" } },
        { ref: "t2", text: "silken tofu", kind: "tofu", path: ["thing", "object", "food", "tofu"], attrs: { texture: "silken" } },
        { ref: "t3", text: "rice", kind: "rice", path: ["thing", "object", "food", "rice"] },
      ],
      kinds: [{ label: "tofu", parent: "food", gloss: "a soft food made by pressing curdled soy milk", aliases: ["doufu"] }],
    });
  await acceptNode(db, "tofu", { by });
});
afterEach(() => opened.close());

describe("canon", () => {
  it("lists canon kinds parent first, with aliases and attributes", async () => {
    await decide(db, { proposal: "kind_alias:doufu=tofu", action: "accept", by });
    // a rejected thing's attributes do not count
    await ingestPlayer(db, { ...turn("c"), run: "r1-c" }, { things: [{ ref: "t1", text: "tofu skin", kind: "tofu", path: ["thing", "object", "food", "tofu"], attrs: { texture: "papery" } }] });
    await decide(db, { proposal: "thing_found:pantry.txt#tofu skin", action: "reject", by });
    const c = await canon(db);
    expect(c.kinds.map((k) => [k.id, k.parent])).toEqual([["thing", null], ["object", "thing"], ["food", "object"], ["tofu", "food"]]);
    const tofu = c.kinds.find((k) => k.id === "tofu")!;
    expect(tofu.aliases).toEqual(["doufu"]);
    expect(tofu.gloss).toBe("a soft food made by pressing curdled soy milk");
    expect(tofu.attributes).toEqual([{ name: "texture", values: ["extra firm", "silken"], from: "seen" }]);
  });
});

describe("release", () => {
  it("freezes canon with a version that must come after the ones out", async () => {
    const r = await release(db, "0.1.0", { note: "first", after: [] });
    expect(r).toMatchObject({ format: "elm-onto-release", version: "0.1.0", note: "first", root: "thing" });
    expect(r.kinds).toHaveLength(4);
    await expect(release(db, "0.1.0", { after: ["0.1.0"] })).rejects.toThrow(/not after 0.1.0/);
    await expect(release(db, "0.0.9", { after: ["0.1.0"] })).rejects.toThrow(/not after 0.1.0/);
    await expect(release(db, "v1")).rejects.toThrow(/three whole numbers/);
    expect(compareVersions("0.10.0", "0.9.0")).toBe(1);
  });
});
