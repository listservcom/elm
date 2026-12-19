# elm

elm helps a person keep track of their stuff: what they have, where it is, what happened to it,
and what needs doing. It is a platform that services plug into, all built on a shared ontology
(the kinds of things there are) and a knowledge graph (what is true of a person's things).

This is the monorepo. It is greenfield: the v1 repos (`elm-v1`, `elm-play`, `elm-loci`, `elm-acta`)
are reference, and what comes from them is logged in [docs/porting.md](docs/porting.md).

## Layout

```
packages/        libraries: each stands alone, with its own README, tests and data
  ui/            elm's look: tokens, the shell (top bar, rails, headers), controls, behaviours
  onto-curate/   building the shared ontology from evidence: assertions, proposals, decisions
  onto-view/     its views: the proposal queue, inspector, kind tree, kind card, things table
apps/            hosts: they wire packages together and run them
  play/          the lab: games that teach us how to extract, classify and name things
data/            what people decide, in git: data/onto/decisions.jsonl
docs/            names.md (the words we use), porting.md (what came from v1)
```

Coming as they are needed, not before: `kernel` (thing refs and ids), `onto` (the ontology
runtime), `loci` (places), `acta`
(events and knowledge), `extract`, `plugin-sdk`, and the apps `web` (the PWA) and `workbench`.

## Start

```bash
pnpm install
pnpm dev          # the play app and its server, at http://localhost:5173
pnpm check        # typecheck, tests, boundaries
pnpm db:reset     # rebuild the lab's database from its files
pnpm onto tree    # the kind tree; also: digest, proposals, accept <kind>
```

Words are defined in [docs/names.md](docs/names.md). The rules for working here are in
[CLAUDE.md](CLAUDE.md).
