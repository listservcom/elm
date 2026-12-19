# data/onto

What a person decides about the shared ontology, in git. The database can always be rebuilt from
these files and the turn files in `apps/play/work/` (`pnpm db:reset`).

- `decisions.jsonl`: one decision per line, in the order made: the proposal, propose, accept, reject
  or reopen, who, when, and its batch. A person's own proposals (a move, a new name) are propose
  lines, with the proposal itself. Never edited by hand; an undo is a new line.
- `canon.json`: canon as it stands, written again after every decision, so a change to canon shows
  as a diff. Read it, do not edit it.
- `releases/onto-<version>.json`: canon frozen with a version (`pnpm onto release 0.1.0 "a note"`).
  A version must come after every release already out. A release is never changed: make the next one.

## A release

```json
{
  "format": "elm-onto-release",
  "version": "0.1.0",
  "created": "2026-12-19T17:50:00.000Z",
  "note": "a first look from round 0",
  "root": "thing",
  "kinds": [
    { "id": "thing", "label": "thing", "gloss": null, "level": "superordinate", "parent": null, "aliases": [], "attributes": [] },
    { "id": "tofu", "label": "tofu", "gloss": "a soft food made by pressing curdled soy milk", "level": "basic",
      "parent": "food", "aliases": ["bean curd", "doufu"],
      "attributes": [{ "name": "texture", "values": ["extra firm", "firm", "silken"], "from": "seen" }] }
  ]
}
```

Kinds come parent first. `attributes` lists what a kind's things were given, most common values
first: `defined` when an accepted split says so (firm tofu is tofu with texture: firm), `seen` when
it only came from things. Things themselves are never in a release.
