// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acceptNode, decide, ingestJudge, ingestPlayer, open, scores, type Db, type Opened } from "../src";

let opened: Opened;
let db: Db;
const by = "person:me";
const turn = (actor: string, n: number) => ({ round: "r1", run: `r1-${actor}-${n}`, sample: "receipt.txt", actor: `player:${actor}` });

// a finds tofu and the total, and puts tofu under soy food; b finds tofu only, under protein food,
// and calls it firm tofu on its second try
const a = {
  things: [
    { ref: "t1", text: "TOFU", kind: "tofu", path: ["thing", "food", "soy food", "tofu"] },
    { ref: "t2", text: "TOTAL 9.99", kind: "total", path: ["thing", "amount", "total"] },
  ],
};
const b = (kind: string) => ({ things: [{ ref: "t1", text: "TOFU", kind, path: ["thing", "food", "protein food", kind] }] });

beforeEach(async () => {
  opened = await open();
  db = opened.db;
  await ingestPlayer(db, turn("a", 1), a);
  await ingestPlayer(db, turn("b", 1), b("tofu"));
  await ingestPlayer(db, turn("b", 2), b("firm tofu"));
  // the judge calls a's total noise and agrees with everything else it sees
  await ingestJudge(db, { ...turn("j", 1), run: "r1-a-1", actor: "judge:j", judges: "player:a" }, a, {
    things: [
      { ref: "t1", found: "signal", named: { mark: "agree" }, placed: { mark: "agree" } },
      { ref: "t2", found: "noise" },
    ],
  });
});
afterEach(() => opened.close());

const of = async (actor: string) => (await scores(db)).players.find((p) => p.actor === actor)!;

describe("scores", () => {
  it("counts signal from the judge where nothing is decided", async () => {
    expect((await of("player:a")).signal).toEqual({ right: 1, of: 2 });
    // nobody judged b's turns, so its signal has nothing to go on; but the judge called the tofu
    // worth keeping on a's turn, so b's coverage counts it
    const sb = await of("player:b");
    expect(sb.signal).toEqual({ right: 0, of: 0 });
    expect(sb.coverage).toEqual({ right: 2, of: 2 });
    expect(sb.score).toBe(50); // coverage 100, steadiness 0
  });

  it("counts against decisions once they are made, and gives lead to who was first", async () => {
    await acceptNode(db, "tofu", { by });
    await decide(db, { proposal: "thing_found:receipt.txt#tofu", action: "accept", by });
    await decide(db, { proposal: "thing_is_a:receipt.txt#tofu>tofu", action: "accept", by });
    const sa = await of("player:a");
    const sb = await of("player:b");
    expect(sa.placement).toEqual({ right: 3, of: 3 }); // tofu>soy food>food>thing, all accepted
    // per claim: food>thing on both tries is right, tofu>protein food lost to soy food; the links of
    // protein food and firm tofu have nothing decided and no judge, so they do not count
    expect(sb.placement).toEqual({ right: 2, of: 3 });
    expect(sb.naming).toEqual({ right: 1, of: 2 }); // tofu right, firm tofu wrong
    expect(sa.coverage).toEqual({ right: 1, of: 1 });
    expect(sb.coverage).toEqual({ right: 2, of: 2 });
    // accept node made six changes (tofu, soy food, food and their links); a proposed all six in the
    // first round, b three of them in the same round: a tie credits both
    expect(sa.lead).toBe(6);
    expect(sb.lead).toBe(3);
  });

  it("counts a folded kind as the kind it went into", async () => {
    await acceptNode(db, "tofu", { by });
    await decide(db, { proposal: "thing_is_a:receipt.txt#tofu>tofu", action: "accept", by });
    await decide(db, {
      proposal: "kind_alias:firm tofu=tofu", action: "propose", by,
      row: { id: "kind_alias:firm tofu=tofu", change: "kind_alias", slot: "alias:firm tofu", subject: "firm tofu", object: "tofu", payload: { label: "firm tofu" } },
    });
    await decide(db, { proposal: "kind_alias:firm tofu=tofu", action: "accept", by });
    expect((await of("player:b")).naming).toEqual({ right: 2, of: 2 });
  });

  it("measures how alike a player's tries are", async () => {
    const sb = await of("player:b");
    expect(sb.steadiness).toEqual({ value: 0, samples: 1 }); // tofu once, firm tofu the next time
  });

  it("says how often the judge agreed, and how often decisions agree with it", async () => {
    const before = (await scores(db)).judges[0]!;
    expect(before.precision.of).toBe(0);
    // six marks: tofu found, its kind, its three links for; the total against
    expect(before.agreeing).toBeCloseTo(5 / 6);
    await decide(db, { proposal: "thing_found:receipt.txt#total 9.99", action: "reject", by });
    expect((await scores(db)).judges[0]!.precision).toEqual({ right: 1, of: 1 });
  });
});
