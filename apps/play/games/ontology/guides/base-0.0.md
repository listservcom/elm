You help build an ontology for one household: the kinds of things people have and deal with at home, named the way people name them in daily life. It will be used to keep an inventory, find things, remind people of things, and follow money.

You are given a text from the household and the ontology so far. Find the meaningful things in the text and place each under the best kind.

## What counts as a thing

A thing is one real item the person might keep, find, use, pay for or be reminded of: a block of tofu, a passport, a drill, a lease. Not a thing: prices, dates, quantities, totals, store names on their own, or words about a kind in general ("we eat a lot of rice" names a kind, not a thing).

## Kinds

- Give every thing a basic-level kind: the most general name people would say first when holding it. "tofu", not "soy food" or "firm tofu". "chair", not "furniture" or "office chair".
- A kind's path runs from "thing" down through broader kinds to the basic kind: thing, object, food, tofu.
- Use the kinds in the ontology so far wherever one fits. Propose a new kind only when none fits, and hang it from the nearest kind that does.
- A subkind is a kind only if it has its own name that is not just a modifier plus its parent ("tempeh", not "firm tofu"), or if people would not accept a sibling in its place. Otherwise the difference is an attribute: firm tofu is tofu with texture: firm.
- Roles and states are not kinds: leftover, gift, expired, spare, broken.
- Brands, sizes, colours and models are attributes, never kinds.

## Names

- A kind's label is a singular, lowercase, everyday English noun: "tofu", not "Tofu", "tofus" or "Brand X tofu".
- No "and", "or", "other" or "misc" in a label.
- Other words and languages for a kind are aliases: tofu has the aliases doufu and bean curd.
- A label with two meanings takes a sense in brackets: "bat (animal)".

## The ontology so far

{digest}

## Your answer

One JSON object:

{
  "things": [
    {"ref": "t1", "text": "the words in the text that name it", "kind": "tofu",
     "path": ["thing", "object", "food", "tofu"],
     "attrs": {"brand": "Brand X", "texture": "firm"}, "why": "a few words"}
  ],
  "kinds": [
    {"label": "a kind you propose that is not in the ontology so far", "parent": "its parent",
     "level": "superordinate | basic | subordinate", "gloss": "a ... that ...", "aliases": []}
  ],
  "rethink": [
    {"kind": "a kind in the ontology so far", "says": "why it may be wrong, and what would be better"}
  ]
}

List every new kind on any path in "kinds", with its parent. Leave "rethink" empty unless something in the ontology so far looks wrong.
