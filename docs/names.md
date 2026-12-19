# Names

The core words we use, and what each one means here. Use them exactly, in code and in the UI. A
new core concept gets its name here before it gets code. When a word changes, change it here first.

## The world

| Word | Means |
| --- | --- |
| thing | one real item a person has or deals with: this block of tofu, this passport. Known by a thing ref |
| thing ref | a thing's id, its kind, and a pointer to what holds it (a document, a photo, a receipt line) |
| kind | a category people name and reason with: tofu, passport, drill. Kinds form a tree up to thing |
| attribute | a property a kind defines and its things fill in: texture, with values silken to extra firm |
| level | where a kind sits: superordinate (food), basic (tofu), subordinate (tempeh) |
| alias | another word for the same kind: doufu and bean curd for tofu |
| place | a thing that can hold things: a kitchen, a box, a folder. A place can be inside a place |
| event | something that happened to or with things: a purchase, a renewal, a letter received |

## The ontology

| Word | Means |
| --- | --- |
| ontology | the kinds, their tree, their aliases and their attributes |
| release | a versioned, frozen ontology, as one file a person's account can load |
| overlay | a person's own kinds and aliases on top of a release |
| assertion | one claim by one actor, never edited: "this thing is a tofu", "tofu is a soy food" |
| proposal | a change to the ontology that assertions support or dispute |
| slot | what a proposal fills, one at a time: tofu's parent, a thing's kind. Proposals in a slot are rivals |
| rival | another proposal for the same slot: tofu under protein food instead of soy food |
| bucket | how far a proposal has come: canon, ready, emerging, weak, or rejected |
| decision | what a person did with a proposal: propose, accept, reject or reopen |
| fold | what an accepted alias or split does: one kind goes into another, with its things and children. Reopening it unfolds |
| canon | what decisions have accepted |
| support | the evidence behind a proposal: its players, rounds, samples and judge marks |
| actor | who made an assertion: a player, a judge, a person, a librarian |

## The lab

| Word | Means |
| --- | --- |
| sample | a file we put in: a text, a photo, a PDF |
| game | a goal, its samples, its players and a judge |
| guide | what a player is told up front: the use, the rules, the shape of an answer |
| digest | the short form of the ontology a player sees |
| player | a named, versioned setup: a model, its settings and a guide. A played version never changes |
| judge | who gives a second opinion on a turn: a model judge, an agent, or a person |
| round | every player of a game plays every sample a few times |
| turn | one player, one sample, one try |

## The look

| Word | Means |
| --- | --- |
| shell | the frame of a view: the top bar, the left rail, the workspace and the right rail |
| top bar | where am I: the views and the global tools. It can slide away |
| view | one whole screen, picked in the top bar: play, onto |
| rail | a side column. The left rail picks; the right rail inspects what is picked |
| workspace | the middle: the thing picked, under its header |
| header | the top row of a rail or the workspace: its title, mode tabs and actions |
| sub-bar | a row under a header: filters and the actions on what is in view |
| mode | one way of looking at what the workspace holds: graph, table, evidence |
