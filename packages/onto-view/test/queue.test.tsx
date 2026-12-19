// The queue with a fake api: rows, filters, and accept all ready as one batch.
import type { ProposalView } from "@elm/onto-curate";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OntoApi } from "../src/api";
import { OntoProvider } from "../src/context";
import { ProposalQueue } from "../src/ProposalQueue";

const view = (id: string, bucket: ProposalView["bucket"], subject: string, object: string): ProposalView => ({
  id, change: "kind_is_a", slot: `parent:${subject}`, subject, object, payload: {}, status: "proposed",
  support: { for: 6, against: 0, players: 3, rounds: 2, samples: 2, judgeFor: 2, judgeAgainst: 0 },
  rivals: [], rivalShare: 0, confidence: 0.85, bucket, disputed: false,
});

let calls: string[];
const api = (rows: ProposalView[]) =>
  ({
    proposals: async () => rows,
    decideMany: async (ids: string[], action: string) => {
      calls.push(`${action}:${ids.join(",")}`);
      return { batch: "b1", decisions: [] };
    },
    decide: async (id: string, action: string) => {
      calls.push(`${action}:${id}`);
      return {};
    },
  }) as unknown as OntoApi;

beforeEach(() => {
  calls = [];
  localStorage.clear();
});
afterEach(cleanup);

describe("queue", () => {
  it("accepts every ready row as one batch", async () => {
    render(
      <OntoProvider api={api([view("a", "ready", "tofu", "soy food"), view("b", "ready", "rice", "grain"), view("c", "weak", "tempeh", "food")])}>
        <ProposalQueue />
      </OntoProvider>,
    );
    await screen.findByText("tofu is a soy food");
    fireEvent.click(screen.getByRole("button", { name: "accept all ready (2)" }));
    await waitFor(() => expect(calls).toEqual(["accept:a,b"]));
  });

  it("hides the buckets that are not picked", async () => {
    render(
      <OntoProvider api={api([view("a", "ready", "tofu", "soy food"), view("c", "weak", "tempeh", "food")])}>
        <ProposalQueue />
      </OntoProvider>,
    );
    await screen.findByText("tempeh is a food");
    fireEvent.click(screen.getByRole("button", { name: "weak" }));
    expect(screen.queryByText("tempeh is a food")).toBeNull();
    expect(screen.getByText("tofu is a soy food")).toBeTruthy();
  });
});
