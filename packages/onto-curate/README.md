# @elm/onto-curate

**Is:** how the shared ontology is built from evidence. Players and judges make **assertions**; the
same claim from anyone lands on the same **proposal**; a person's **decisions** on proposals make
**canon**. It gives the views what they show: proposals with their support and rivals, the kind tree
with things counted, the things, and the digest players are shown.

**Is not:** the ontology an app runs on (that is `onto`, which loads a release), a game (that is
`apps/play`), or a UI (that is `onto-view`). It calls no model and serves no HTTP.

## Use

```ts
import { open, ingestPlayer, ingestJudge, proposals, decide, acceptNode, tree, digest } from "@elm/onto-curate";
import { jsonlLog } from "@elm/onto-curate/files";

const { db } = await open("work/onto");             // PGlite on a folder; no folder = in memory
await ingestPlayer(db, turn, playerAnswer);           // turn = { round, run, sample, actor: "player:plain-0.0" }
await ingestJudge(db, { ...judgeTurn, judges: turn.actor }, playerAnswer, judgeAnswer);
const ready = await proposals(db, { buckets: ["ready"] });
await decide(db, { proposal: ready[0].id, action: "accept", by: "person:me" }, jsonlLog("data/onto/decisions.jsonl"));
await acceptNode(db, "tofu", { by: "person:me" }, log);  // the kind and its path up to canon, in one batch
console.log(await digest(db));
```

## How it holds together

- **Files are the truth.** Turns are files the host keeps; decisions are appended to a JSONL log.
  The database is rebuilt by ingesting the turns again and replaying the log (`replay`). So every id
  is deterministic: a proposal's id is its key (`kind_is_a:tofu>soy food`), an assertion's is its run,
  actor and place.
- **Rivals share a slot** (`parent:tofu`, `kind_of:<thing>`): one proposal per slot can be accepted, and
  accepting a rival puts the one before it back to proposed.
- **Buckets** (canon, ready, emerging, weak, rejected) come from status, support and a Wilson
  confidence, with the thresholds in `support.ts`. `disputed` marks a close rival or judges against.
- **Schema** is `schema.ts`, pushed on open. No migrations while it moves.
