# play

**Is:** the lab. Games that teach us how to extract, classify and name things, starting with the
ontology game. It may be messy: things settle here before they move into packages.

**Is not:** a library. Nothing imports from it. When a part of it is needed elsewhere, it moves into
a package first.

```bash
pnpm dev      # from the repo root, or `pnpm --filter @elm/play dev`
```

Now: the shell, with the play view (games, a round's turns, review and scores) and the onto view
(kinds, and a kind's graph, things, evidence and history), both empty. Next: the server (Hono, model
calls, PGlite) and the ontology game.
