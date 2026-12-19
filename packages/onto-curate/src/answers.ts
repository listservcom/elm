// What a player and a judge answer, as the game asks for it (see the design doc, "The game").
// Answers come from models, so `readPlayer` and `readJudge` take anything and keep what fits,
// listing what they dropped as problems instead of throwing.

export interface PlayerThing {
  ref: string;
  text: string;
  kind: string;
  path: string[];
  attrs: Record<string, string>;
  why?: string;
}

export interface PlayerKind {
  label: string;
  parent?: string;
  level?: string;
  gloss?: string;
  aliases: string[];
}

export interface Rethink {
  kind: string;
  says: string;
}

export interface PlayerAnswer {
  things: PlayerThing[];
  kinds: PlayerKind[];
  rethink: Rethink[];
}

export type Mark = "agree" | "better";

export interface JudgeThing {
  ref: string;
  found: "signal" | "noise";
  foundWhy?: string;
  named?: { mark: Mark; kind?: string; why?: string };
  placed?: { mark: Mark; path?: string[]; why?: string };
  split?: { mark: Mark; kind?: string; attr?: string; value?: string; why?: string };
}

export interface JudgeAnswer {
  things: JudgeThing[];
  missed: Omit<PlayerThing, "ref">[];
  rethink: Rethink[];
}

export interface Read<T> {
  answer: T;
  problems: string[];
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter((s): s is string => !!s) : []);
const obj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.map(obj).filter((o): o is Record<string, unknown> => !!o) : [];
const mark = (v: unknown): Mark | undefined => (v === "agree" || v === "better" ? v : undefined);

function attrs(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(obj(v) ?? {})) {
    if (typeof val === "string" || typeof val === "number") out[k.trim().toLowerCase()] = String(val).trim();
  }
  return out;
}

function thingOf(o: Record<string, unknown>, at: string, problems: string[]): Omit<PlayerThing, "ref"> | undefined {
  const text = str(o.text);
  const kind = str(o.kind);
  if (!text || !kind) {
    problems.push(`${at}: a thing needs text and kind`);
    return undefined;
  }
  return { text, kind, path: strs(o.path), attrs: attrs(o.attrs), why: str(o.why) };
}

function rethinks(v: unknown, problems: string[]): Rethink[] {
  return list(v).flatMap((o, i) => {
    const kind = str(o.kind);
    const says = str(o.says);
    if (kind && says) return [{ kind, says }];
    problems.push(`rethink ${i}: needs kind and says`);
    return [];
  });
}

export function readPlayer(raw: unknown): Read<PlayerAnswer> {
  const problems: string[] = [];
  const o = obj(raw) ?? {};
  const things = list(o.things).flatMap((t, i) => {
    const thing = thingOf(t, `thing ${i}`, problems);
    return thing ? [{ ref: str(t.ref) ?? `t${i + 1}`, ...thing }] : [];
  });
  const kinds = list(o.kinds).flatMap((k, i) => {
    const label = str(k.label);
    if (!label) {
      problems.push(`kind ${i}: needs a label`);
      return [];
    }
    return [{ label, parent: str(k.parent), level: str(k.level), gloss: str(k.gloss), aliases: strs(k.aliases) }];
  });
  return { answer: { things, kinds, rethink: rethinks(o.rethink, problems) }, problems };
}

export function readJudge(raw: unknown): Read<JudgeAnswer> {
  const problems: string[] = [];
  const o = obj(raw) ?? {};
  const things = list(o.things).flatMap((t, i) => {
    const ref = str(t.ref);
    const found = t.found === "noise" ? "noise" : t.found === "signal" ? "signal" : undefined;
    if (!ref || !found) {
      problems.push(`judged thing ${i}: needs ref and found`);
      return [];
    }
    const named = obj(t.named);
    const placed = obj(t.placed);
    const split = obj(t.split);
    const one: JudgeThing = { ref, found, foundWhy: str(t.foundWhy ?? t.why) };
    if (named && mark(named.mark)) one.named = { mark: mark(named.mark)!, kind: str(named.kind), why: str(named.why) };
    if (placed && mark(placed.mark))
      one.placed = { mark: mark(placed.mark)!, path: strs(placed.path), why: str(placed.why) };
    if (split && mark(split.mark))
      one.split = {
        mark: mark(split.mark)!,
        kind: str(split.kind),
        attr: str(split.attr),
        value: str(split.value),
        why: str(split.why),
      };
    return [one];
  });
  const missed = list(o.missed).flatMap((t, i) => {
    const thing = thingOf(t, `missed ${i}`, problems);
    return thing ? [thing] : [];
  });
  return { answer: { things, missed, rethink: rethinks(o.rethink, problems) }, problems };
}
