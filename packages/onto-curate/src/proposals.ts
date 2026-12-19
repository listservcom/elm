// The kinds of change, and their keys. A proposal's id is its key, so the same claim from any actor,
// in any round, lands on the same proposal. Proposals that share a slot are rivals.

export type Change = "kind_new" | "kind_is_a" | "kind_alias" | "kind_to_attr" | "thing_found" | "thing_is_a";

export interface ProposalRow {
  id: string;
  change: Change;
  slot: string;
  subject: string;
  object: string | null;
  payload: Record<string, unknown>;
}

export const kindNew = (kind: string): ProposalRow => ({
  id: `kind:${kind}`, change: "kind_new", slot: `kind:${kind}`, subject: kind, object: null, payload: {},
});

/** child is a parent: only one parent per child can be canon, so they share the child's slot */
export const kindIsA = (child: string, parent: string): ProposalRow => ({
  id: `kind_is_a:${child}>${parent}`, change: "kind_is_a", slot: `parent:${child}`, subject: child, object: parent, payload: {},
});

/** alias is another word for kind */
export const kindAlias = (alias: string, kind: string, label: string): ProposalRow => ({
  id: `kind_alias:${alias}=${kind}`, change: "kind_alias", slot: `alias:${alias}`, subject: alias, object: kind, payload: { label },
});

/** kind is really parent with attr = value: firm tofu is tofu with texture = firm */
export const kindToAttr = (kind: string, parent: string, attr: string, value: string): ProposalRow => ({
  id: `kind_to_attr:${kind}=>${parent}.${attr}=${value}`, change: "kind_to_attr", slot: `split:${kind}`,
  subject: kind, object: parent, payload: { attr, value },
});

/** the thing is meaningful: worth keeping */
export const thingFound = (thing: string): ProposalRow => ({
  id: `thing_found:${thing}`, change: "thing_found", slot: `found:${thing}`, subject: thing, object: null, payload: {},
});

/** the thing is a kind: one kind per thing can be canon */
export const thingIsA = (thing: string, kind: string): ProposalRow => ({
  id: `thing_is_a:${thing}>${kind}`, change: "thing_is_a", slot: `kind_of:${thing}`, subject: thing, object: kind, payload: {},
});
