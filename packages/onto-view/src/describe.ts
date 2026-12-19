// A proposal as a sentence a person reads at a glance: "tofu is a soy food".
import type { Change, ProposalView } from "@elm/onto-curate";

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");
const a = (word: string) => `${article(word)} ${word}`;

/** A thing's words, from its id: "receipt.txt#ex firm tofu 14oz" → "ex firm tofu 14oz" */
export const thingText = (id: string) => id.slice(id.indexOf("#") + 1);
export const thingSample = (id: string) => id.slice(0, id.indexOf("#"));

export function describe(p: Pick<ProposalView, "change" | "subject" | "object" | "payload">): string {
  switch (p.change) {
    case "kind_new":
      return `${p.subject} is a kind`;
    case "kind_is_a":
      return `${p.subject} is ${a(p.object ?? "")}`;
    case "kind_alias":
      return `"${String(p.payload.label ?? p.subject)}" means ${p.object}`;
    case "kind_to_attr":
      return `${p.subject} is ${p.object} with ${String(p.payload.attr)}: ${String(p.payload.value)}`;
    case "thing_found":
      return `"${thingText(p.subject)}" is worth keeping`;
    case "thing_is_a":
      return `"${thingText(p.subject)}" is ${a(p.object ?? "")}`;
  }
}

/** The words for each kind of change, as the filters show them. */
export const CHANGES: { id: string; label: string; changes: Change[] }[] = [
  { id: "kinds", label: "kinds", changes: ["kind_new"] },
  { id: "links", label: "parents", changes: ["kind_is_a"] },
  { id: "aliases", label: "aliases", changes: ["kind_alias"] },
  { id: "splits", label: "attributes", changes: ["kind_to_attr"] },
  { id: "found", label: "found", changes: ["thing_found"] },
  { id: "things", label: "things", changes: ["thing_is_a"] },
];
