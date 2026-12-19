# data/onto

What a person decides about the shared ontology, in git. The database can always be rebuilt from
these files and the turn files in `apps/play/work/` (`pnpm db:reset`).

- `decisions.jsonl`: one decision per line, in the order made: the proposal, accept, reject or
  reopen, who, when, and its batch. Never edited by hand; an undo is a new line.
