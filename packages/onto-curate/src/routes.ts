// The engine over HTTP, for any host to mount: app.route("/api/onto", ontoRoutes({ db, log })).
// JSON in, JSON out, nothing else. The host decides where the database is and who "by" is.
import { Hono } from "hono";
import type { Db } from "./db";
import { acceptNode, decide, decideMany, undoBatch, type Action, type DecisionLog } from "./decide";
import { evidence, history, rethinks, rounds } from "./evidence";
import type { Change } from "./proposals";
import { BUCKETS, proposals, type Bucket } from "./support";
import { digest, things, tree } from "./tree";

export interface RouteOptions {
  db: () => Db | Promise<Db>;
  log?: DecisionLog;
  /** who the decisions are by: the person using the host */
  by?: string;
}

const listOf = (s: string | undefined) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : undefined);
const bucketsOf = (s: string | undefined) => listOf(s)?.filter((b): b is Bucket => (BUCKETS as string[]).includes(b));
const ACTIONS: Action[] = ["accept", "reject", "reopen"];

export function ontoRoutes(o: RouteOptions) {
  const by = o.by ?? "person:me";
  const app = new Hono();

  app.onError((error, c) => c.json({ error: error.message }, 400));

  app.get("/rounds", async (c) => c.json(await rounds(await o.db())));

  app.get("/proposals", async (c) => {
    const q = c.req.query();
    return c.json(
      await proposals(await o.db(), {
        round: q.round, change: listOf(q.change) as Change[] | undefined, subject: q.subject, about: q.about, buckets: bucketsOf(q.buckets),
      }),
    );
  });

  app.get("/evidence", async (c) => c.json(await evidence(await o.db(), c.req.query("proposal") ?? "")));

  app.get("/tree", async (c) => c.json(await tree(await o.db(), { buckets: bucketsOf(c.req.query("buckets")) })));

  app.get("/things", async (c) => {
    const q = c.req.query();
    return c.json(await things(await o.db(), { kind: q.kind, inherited: q.inherited === "1", buckets: bucketsOf(q.buckets) }));
  });

  app.get("/digest", async (c) => {
    const buckets = bucketsOf(c.req.query("buckets"));
    return c.text(await digest(await o.db(), buckets ? { buckets } : undefined));
  });

  /** One kind for its card: the node, what is proposed about it, its rethinks and its decisions. */
  app.get("/kind", async (c) => {
    const id = c.req.query("id") ?? "";
    const db = await o.db();
    const node = (await tree(db, { buckets: [...BUCKETS] })).find((n) => n.id === id) ?? null;
    return c.json({
      node,
      proposals: await proposals(db, { about: id, change: ["kind_new", "kind_is_a", "kind_alias", "kind_to_attr"] }),
      rethinks: await rethinks(db, id),
      history: await history(db, id),
    });
  });

  app.get("/history", async (c) => c.json(await history(await o.db(), c.req.query("subject"))));

  app.post("/decide", async (c) => {
    const body = await c.req.json<{ proposal: string; action: Action; note?: string }>();
    if (!ACTIONS.includes(body.action)) throw new Error(`unknown action ${body.action}`);
    return c.json(await decide(await o.db(), { proposal: body.proposal, action: body.action, note: body.note, by }, o.log));
  });

  app.post("/decide-many", async (c) => {
    const body = await c.req.json<{ ids: string[]; action: Action; note?: string }>();
    if (!ACTIONS.includes(body.action)) throw new Error(`unknown action ${body.action}`);
    const made = await decideMany(await o.db(), body.ids, { action: body.action, note: body.note, by }, o.log);
    return c.json({ batch: made[0]?.batch ?? null, decisions: made });
  });

  app.post("/accept-node", async (c) => {
    const body = await c.req.json<{ kind: string; note?: string }>();
    const made = await acceptNode(await o.db(), body.kind, { by, note: body.note }, o.log);
    return c.json({ batch: made[0]?.batch ?? null, decisions: made });
  });

  app.post("/undo", async (c) => {
    const body = await c.req.json<{ batch: string }>();
    return c.json(await undoBatch(await o.db(), body.batch, by, o.log));
  });

  return app;
}
