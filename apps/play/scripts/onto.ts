// pnpm onto <command>: look at the ontology from a terminal while the views are being built.
//
//   reset                 rebuild the database from the turn files and the decisions log
//   tree [buckets]        the kind tree, e.g. `tree canon,ready` (all but rejected by default)
//   digest [buckets]      what players are shown (canon,ready by default)
//   proposals [buckets]   proposals with support, rivals and bucket
//   accept <kind>         accept a kind as a node, with its path up to canon
import { BUCKETS, acceptNode, digest, proposals, tree, type Bucket } from "@elm/onto-curate";
import { decisionLog, openStore, reset } from "../src/server/store";

const [command = "tree", arg] = process.argv.slice(2);
const buckets = (s?: string): Bucket[] | undefined =>
  s ? (s.split(",").filter((b) => (BUCKETS as string[]).includes(b)) as Bucket[]) : undefined;

if (command === "reset") {
  const { opened, counts } = await reset();
  console.log(`rebuilt: ${counts.players} player turns, ${counts.judges} judge turns, ${counts.decisions} decisions`);
  for (const p of counts.problems) console.log(`  ${p}`);
  await opened.close();
} else {
  const { db, close } = await openStore();
  if (command === "tree") {
    const nodes = await tree(db, { buckets: buckets(arg) });
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const walk = (id: string, depth: number) => {
      const n = byId.get(id)!;
      const marks = [n.bucket, n.disputed ? "disputed" : "", n.parents > 1 ? `${n.parents} parents` : ""].filter(Boolean);
      console.log(`${"  ".repeat(depth)}${n.label}  ${n.direct}/${n.total}  [${marks.join(", ")}]`);
      for (const c of n.children) walk(c, depth + 1);
    };
    walk("thing", 0);
  } else if (command === "digest") {
    console.log(await digest(db, arg ? { buckets: buckets(arg) } : undefined));
  } else if (command === "proposals") {
    for (const p of await proposals(db, { buckets: buckets(arg) })) {
      const s = p.support;
      const rival = p.rivals[0] ? `  rival ${p.rivals[0].id} (${p.rivals[0].for})` : "";
      console.log(
        `${p.bucket.padEnd(9)} ${p.confidence.toFixed(2)}  ${p.id}  for ${s.for} against ${s.against}  players ${s.players} rounds ${s.rounds}  judge +${s.judgeFor}/-${s.judgeAgainst}${rival}`,
      );
    }
  } else if (command === "accept" && arg) {
    const made = await acceptNode(db, arg, { by: "person:me" }, decisionLog());
    for (const d of made) console.log(`accepted ${d.proposal}`);
  } else {
    console.log("commands: reset | tree [buckets] | digest [buckets] | proposals [buckets] | accept <kind>");
  }
  await close();
}
