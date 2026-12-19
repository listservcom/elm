// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ingestPlayer, open, type Opened } from "../src";
import { ontoRoutes } from "../src/routes";
import type { DecisionRecord } from "../src/decide";

let opened: Opened;
let logged: DecisionRecord[];
let app: ReturnType<typeof ontoRoutes>;

beforeEach(async () => {
  opened = await open();
  logged = [];
  app = ontoRoutes({ db: () => opened.db, log: { append: (r) => void logged.push(r) }, by: "person:test" });
  for (const actor of ["player:a", "player:b"])
    await ingestPlayer(opened.db, { round: "r1", run: `r1-${actor}`, sample: "receipt.txt", actor }, {
      things: [{ ref: "t1", text: "TOFU", kind: "tofu", path: ["thing", "food", "tofu"] }],
    });
});
afterEach(() => opened.close());

const post = (path: string, body: unknown) =>
  app.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("routes", () => {
  it("lists rounds, proposals, the tree and a kind", async () => {
    expect(await (await app.request("/rounds")).json()).toEqual([{ id: "r1", turns: 2, samples: 1, open: 6 }]);
    const props = (await (await app.request("/proposals?round=r1&change=kind_is_a")).json()) as { id: string }[];
    expect(props.map((p) => p.id).sort()).toEqual(["kind_is_a:food>thing", "kind_is_a:tofu>food"]);
    const tree = (await (await app.request("/tree")).json()) as { id: string; total: number }[];
    expect(tree.find((n) => n.id === "thing")?.total).toBe(1);
    const kind = (await (await app.request("/kind?id=tofu")).json()) as { node: { parent: string } };
    expect(kind.node.parent).toBe("food");
  });

  it("decides, logs by the host's person, and undoes a batch", async () => {
    const made = (await (await post("/accept-node", { kind: "tofu" })).json()) as { batch: string };
    expect(logged.map((d) => d.proposal)).toEqual(["kind:tofu", "kind_is_a:tofu>food", "kind:food", "kind_is_a:food>thing"]);
    expect(logged.every((d) => d.by === "person:test")).toBe(true);
    expect(await (await app.request("/digest?buckets=canon")).text()).toBe("thing\n  food: tofu");
    await post("/undo", { batch: made.batch });
    expect(await (await app.request("/digest?buckets=canon")).text()).toBe("thing");
  });

  it("says what went wrong as JSON", async () => {
    const r = await post("/decide", { proposal: "kind:nothing", action: "accept" });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "no proposal kind:nothing" });
    expect((await post("/decide", { proposal: "kind:tofu", action: "maybe" })).status).toBe(400);
  });
});
