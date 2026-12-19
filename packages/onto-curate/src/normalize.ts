// Labels as players write them ("Tofus", " soy foods ", "Bat (Animal)") become kind ids ("tofu",
// "soy food", "bat (animal)"). Deterministic and small on purpose: it never guesses that two different
// words mean the same kind. Merging doufu into tofu is a person's decision, not the resolver's.

const IRREGULAR: Record<string, string> = {
  people: "person", children: "child", men: "man", women: "woman", feet: "foot", teeth: "tooth",
  mice: "mouse", geese: "goose", knives: "knife", wives: "wife", lives: "life", leaves: "leaf",
  shelves: "shelf", loaves: "loaf", halves: "half", wolves: "wolf", dice: "die",
};

// words that look plural but name one kind, or have no singular people use
const SAME = new Set([
  "series", "species", "news", "scissors", "pants", "jeans", "shorts", "glasses", "clothes", "headphones",
  "earbuds", "tongs", "pliers", "binoculars", "tweezers", "leggings", "pajamas", "sunglasses", "goggles",
  "electronics", "groceries", "toiletries", "supplies", "means", "chess", "mathematics", "physics",
]);

export function singular(word: string): string {
  if (SAME.has(word) || word.length <= 3) return word;
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (/(ss|us|is)$/.test(word)) return word; // glass, cactus, tennis
  if (/ies$/.test(word)) return word.slice(0, -3) + "y"; // berries
  if (/oes$/.test(word)) return word.slice(0, -2); // potatoes
  if (/(ch|sh|x|z|sses)es$/.test(word)) return word.slice(0, -2); // boxes, dishes
  if (/s$/.test(word)) return word.slice(0, -1); // apples
  return word;
}

/** A label as a kind id: lowercase, one space between words, the last word singular, a sense kept. */
export function kindId(label: string): string {
  const s = label.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ").replace(/[.,;:!]+$/, "");
  const match = s.match(/^(.*?)\s*(\([^)]*\))?$/);
  const head = (match?.[1] ?? s).trim();
  const sense = match?.[2];
  const words = head.split(" ");
  words[words.length - 1] = singular(words[words.length - 1] ?? "");
  const id = words.join(" ");
  return sense ? `${id} ${sense}` : id;
}

/** A thing's id: its sample and its text as found, with case and spacing taken out. */
export function thingId(sample: string, text: string): string {
  return `${sample}#${text.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ")}`;
}

export const ROOT = "thing";
