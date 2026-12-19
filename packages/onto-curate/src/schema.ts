// The tables. Everything here can be rebuilt from files: turns (what actors said) and the decisions
// log (what a person did). So ids are deterministic: the same files always give the same rows.
//
// assertion: one claim by one actor, never edited.
// proposal: a change to the ontology that assertions are for or against. Its id is its key.
// decision: what a person did with a proposal. Replayed in order, they give each proposal's status.
// kind, thing: what the proposals are about, so the views can join on them.
import { index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const actor = pgTable("actor", {
  // "player:plain-0.0", "judge:plain-0.0", "person:me", "system"
  id: text("id").primaryKey(),
  role: text("role").notNull(), // player | judge | person | librarian | system
  name: text("name").notNull(),
});

export const kind = pgTable("kind", {
  // the preferred label, normalized, with its sense if it has one: "tofu", "bat (animal)"
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  gloss: text("gloss"),
  level: text("level"), // superordinate | basic | subordinate
});

export const thing = pgTable(
  "thing",
  {
    // the sample and the thing's text as found, normalized: "receipt.jpg#brand x ex firm tofu 14oz"
    id: text("id").primaryKey(),
    sample: text("sample").notNull(),
    text: text("text").notNull(),
  },
  (t) => [index("thing_sample").on(t.sample)],
);

export const proposal = pgTable(
  "proposal",
  {
    // the key: "kind:tofu", "kind_is_a:tofu>soy food", "thing_is_a:<thing>>tofu", "kind_alias:doufu=tofu"
    id: text("id").primaryKey(),
    change: text("change").notNull(), // kind_new | kind_is_a | kind_alias | kind_to_attr | thing_found | thing_is_a
    // proposals in the same slot are rivals: only one can be accepted. "parent:tofu", "kind_of:<thing>"
    slot: text("slot").notNull(),
    subject: text("subject").notNull(), // the kind or thing it is about
    object: text("object"), // the parent, the kind, the alias's kind
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("proposed"), // proposed | accepted | rejected
  },
  (t) => [index("proposal_slot").on(t.slot), index("proposal_subject").on(t.subject)],
);

export const assertion = pgTable(
  "assertion",
  {
    // "<run>:<n>": the run it came from and its place in that run's answer
    id: text("id").primaryKey(),
    actorId: text("actor_id").notNull(),
    round: text("round").notNull(),
    run: text("run").notNull(),
    sample: text("sample").notNull(),
    claim: text("claim").notNull(), // the proposal's change, or rethink
    proposalId: text("proposal_id"), // null for a rethink, which is a note about a kind, not a change
    stance: text("stance").notNull(), // for | against
    subject: text("subject").notNull(),
    why: text("why"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    repliesTo: text("replies_to"), // a judge's mark points at the player's assertion it judges
  },
  (t) => [index("assertion_proposal").on(t.proposalId), index("assertion_subject").on(t.subject)],
);

export const decision = pgTable("decision", {
  seq: integer("seq").primaryKey(), // order in the decisions log
  proposalId: text("proposal_id").notNull(),
  action: text("action").notNull(), // accept | reject | reopen
  by: text("by").notNull(),
  note: text("note"),
  batch: text("batch"),
  at: timestamp("at", { withTimezone: true, mode: "string" }).notNull(),
});

// which runs have been read in, so ingesting the same turn twice changes nothing
export const ingested = pgTable("ingested", { run: text("run").notNull(), actorId: text("actor_id").notNull() }, (t) => [
  primaryKey({ columns: [t.run, t.actorId] }),
]);
