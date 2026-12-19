# Working in elm

Read this before changing anything. It holds for people and agents alike.

## The shape

- `packages/` are libraries. `apps/` are hosts that wire packages together. Dependencies point one
  way: apps → views → engines → kernel and ui. `pnpm boundaries` enforces it
  (`.dependency-cruiser.cjs`); a failing boundary is a design question, not a lint to silence.
- Engines (onto, loci, acta, extract) never import each other. They share ids and data formats
  (a thing ref, a kind id, an ontology release), never code. Hosts do the wiring.
- Engines have no UI and no HTTP of their own beyond an optional `routes.ts` a host can mount.
  Their functions take a `db` and plain data, so they run in a test, a script or a server.
- Views are React components that take an API client and fill the shell's regions. Any host can
  mount them.
- A package's README opens with what it **is** and what it **is not**. When scope creeps, the
  "is not" line is where to look.
- `apps/play` is the lab and may be messy. Something moves into `packages/` once it has settled
  and a second place needs it. Never before.

## Names

Every core word is defined in [docs/names.md](docs/names.md). A new core concept gets its name
there before it gets code. Use the words exactly, in code and in the UI.

## Data, while the design moves

- Files are the truth; the database can be rebuilt. What a run makes goes to `work/` as files.
  Decisions a person makes are appended to files under `data/`, in git.
- Schemas are Drizzle `schema.ts` files. No migrations until a schema settles: a database remembers
  the schema it was made with, and when `schema.ts` changes it is rebuilt from files (the lab does
  this on its own; `pnpm db:reset` does it on demand). So change a schema freely.
- The local database is PGlite (Postgres in process): the same SQL that Supabase runs later.

## The look

The UI rules live in [packages/ui/GUIDE.md](packages/ui/GUIDE.md): one job per region, flush
edges, sizes and colours from tokens only, empty states show nothing. Read it before adding UI.

## Porting from v1

The v1 repos are reference. Bring a piece over on purpose, reshape it to fit here, and add a row to
[docs/porting.md](docs/porting.md): where it came from, where it went, and why.

## Commands

```bash
pnpm install
pnpm dev          # apps/play
pnpm check        # typecheck + tests + boundaries: run before every commit
pnpm db:reset     # rebuild the lab's database from its files
pnpm onto tree    # look at the ontology: tree, digest, proposals, accept <kind>
```

## Writing

Plain words, short sentences. Comments say why, not what. No emoji.
