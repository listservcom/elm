// Asking a model: one function, whichever company runs it. The model's name picks the company
// (claude-* is Anthropic, anything else OpenAI). Keys come from the environment: OPENAI_API_KEY,
// ANTHROPIC_API_KEY. Ported from elm-play's ask/ (docs/porting.md).
//
// An Asker never throws: a failure comes back as a Call with an error, so one bad turn does not stop
// a round. Tests pass a scripted Asker instead of the real one.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

export type Reasoning = "none" | "low" | "medium" | "high";

export interface Ask {
  model: string;
  reasoning: Reasoning;
  instructions: string;
  text: string;
}

export interface Call extends Ask {
  answer: string;
  error: string;
  inputTokens: number | null;
  outputTokens: number | null;
  seconds: number;
}

export type Asker = (ask: Ask) => Promise<Call>;

// a call that hangs fails after this long, and is tried once more
const TIMEOUT_MS = 180_000;
const RETRIES = 1;
const MAX_TOKENS = 16_000;

export const company = (model: string) => (model.startsWith("claude") ? "anthropic" : "openai");

async function anthropic(a: Ask): Promise<{ answer: string; input: number; output: number }> {
  const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: RETRIES });
  const response = await client.messages.create({
    model: a.model,
    max_tokens: MAX_TOKENS,
    system: a.instructions,
    messages: [{ role: "user", content: a.text }],
    ...(a.reasoning === "none" ? {} : { output_config: { effort: a.reasoning } }),
  });
  if (response.stop_reason === "max_tokens") throw new Error(`the answer was cut off at ${MAX_TOKENS} tokens`);
  const answer = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return { answer, input: response.usage.input_tokens, output: response.usage.output_tokens };
}

async function openai(a: Ask): Promise<{ answer: string; input: number; output: number }> {
  const client = new OpenAI({ timeout: TIMEOUT_MS, maxRetries: RETRIES });
  const response = await client.responses.create({
    model: a.model,
    instructions: a.instructions,
    // JSON mode needs the word "json" in the input
    input: [{ role: "user", content: [{ type: "input_text", text: `${a.text}\n\nAnswer with one json object.` }] }],
    text: { format: { type: "json_object" } },
    reasoning: { effort: a.reasoning },
  });
  if (response.status !== "completed") throw new Error(`the answer was not completed (${response.status})`);
  return { answer: response.output_text, input: response.usage?.input_tokens ?? 0, output: response.usage?.output_tokens ?? 0 };
}

/** The real asker: it calls the company that runs the model. */
export const ask: Asker = async (a) => {
  const start = performance.now();
  try {
    const r = await (company(a.model) === "anthropic" ? anthropic(a) : openai(a));
    return { ...a, answer: r.answer, error: "", inputTokens: r.input, outputTokens: r.output, seconds: (performance.now() - start) / 1000 };
  } catch (error) {
    return {
      ...a, answer: "", error: error instanceof Error ? error.message : String(error), inputTokens: null, outputTokens: null,
      seconds: (performance.now() - start) / 1000,
    };
  }
};

/** The JSON object in an answer: the whole text, or else the span from its first { to its last }. */
export function jsonOf(answer: string): unknown {
  try {
    return JSON.parse(answer);
  } catch {
    const start = answer.indexOf("{");
    const end = answer.lastIndexOf("}");
    if (start < 0 || end <= start) return undefined;
    try {
      return JSON.parse(answer.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}
