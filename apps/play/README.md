# play

**Is:** the lab. Games that teach us how to extract, classify and name things, starting with the
ontology game. It may be messy: things settle here before they move into packages.

**Is not:** a library. Nothing imports from it. When a part of it is needed elsewhere, it moves into
a package first.

## The ontology game

Players read household texts and name and place every meaningful thing; a judge gives a second
opinion on each turn. Every turn becomes assertions in `@elm/onto-curate`, and canon grows from the
decisions you make on them.

```bash
cp ../../.env.example ../../.env   # then fill in the keys you use
pnpm play round                    # every player, every sample, twice; then the judge
pnpm play round --repeats 1 --samples receipt.txt --players plain-0.0 --no-judge
pnpm play prompt plain-0.0 receipt.txt   # what a player is sent, without sending it
pnpm onto proposals                # what the round said: support, rivals, bucket
pnpm onto tree                     # the kind tree with things counted
pnpm onto accept tofu              # accept a kind and its path up to canon
pnpm onto reset                    # rebuild the database from the turn files and decisions
```

## The files

| Where | What |
| --- | --- |
| `games/ontology/game.json` | the goal, samples, players, judge, repeats, and the buckets the digest shows |
| `games/ontology/guides/` | what players are told: `base-0.0.md`, with `{digest}` where the ontology goes |
| `games/ontology/players/` | a player: its model, reasoning and guide. A played version never changes: copy it to the next version |
| `games/ontology/judges/` | a judge: its model and prompt |
| `games/samples/` | invented household texts, safe to share |
| `work/rounds/<round>/` | what a round made: `round.json`, `turns/`, `calls/` (ignored by git) |
| `work/onto/` | the database, rebuilt from the turn files whenever needed (ignored by git) |

## In the browser

`pnpm dev` runs the web app and the lab's server (`src/server/main.ts`, on port 8787) together; open
http://localhost:5173.

- **play**: pick a round on the left. **review** is the queue of everything the round said: filter by
  kind of change and bucket, check rows and accept or reject them as one batch, or accept all ready.
  Keys: j and k move, a accepts, r rejects, x checks, u undoes the last batch. The right rail shows the
  proposal picked, its rivals (pick one) and the evidence behind it. **turns** lists each turn: who,
  which sample, how many things, what went wrong, time and tokens.
- **onto**: the kind tree on the left, through the perspectives you pick (canon, ready, emerging,
  weak, rejected), with things counted here and in all. A kind's **graph** (its subtree left to right:
  accepted links solid, weight for support, other proposed parents dashed), **things** (click one for
  its card: its words marked in the sample, keep or noise, its rival kinds), **evidence** and
  **history**, and on the right its card: parents, aliases, attribute splits, rename, move and
  **accept node**.

- **new round**: the + at the top of the rounds rail. Pick players, samples, tries and the judge; the
  estimate of turns, tokens and time comes from what turns cost before. A round needs the keys its
  models use in `.env`; the form says which are missing. While it plays, the rail and the header count
  its turns, the review and scores fill in as they land, and **stop** lets the turns already asking
  finish but starts no more.

The server holds the database while it runs, so `pnpm onto` and `pnpm play round` refuse to open it
then: stop `pnpm dev` first, or play the round from the browser. Decisions made in the browser go to `data/onto/decisions.jsonl` like any
other.
