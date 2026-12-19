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

The web app (`pnpm dev`) shows the shell with the play and onto views, still empty. Next: the server
the views talk to, and the proposal queue.
