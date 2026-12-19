// Files, for hosts that run on Node: the decisions log as JSONL, one decision per line, in git.
// Kept apart from the engine so the engine itself never touches the file system.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import type { DecisionLog, DecisionRecord } from "./decide";

export function readJsonl<T>(path: string): T[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as T);
}

export function appendJsonl(path: string, record: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, JSON.stringify(record) + "\n");
}

/** A decision log that appends to a JSONL file. */
export function jsonlLog(path: string): DecisionLog {
  return { append: (record: DecisionRecord) => appendJsonl(path, record) };
}

export const readDecisions = (path: string) => readJsonl<DecisionRecord>(path);
