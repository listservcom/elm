import { describe as group, expect, it } from "vitest";
import { describe } from "../src/describe";

const p = (change: string, subject: string, object: string | null = null, payload: Record<string, unknown> = {}) =>
  ({ change, subject, object, payload }) as Parameters<typeof describe>[0];

group("proposal sentences", () => {
  it("reads at a glance", () => {
    expect(describe(p("kind_is_a", "tofu", "soy food"))).toBe("tofu is a soy food");
    expect(describe(p("kind_is_a", "oat milk", "item"))).toBe("oat milk is an item");
    expect(describe(p("kind_alias", "doufu", "tofu", { label: "Doufu" }))).toBe('"Doufu" means tofu');
    expect(describe(p("kind_to_attr", "firm tofu", "tofu", { attr: "texture", value: "firm" }))).toBe("firm tofu is tofu with texture: firm");
    expect(describe(p("thing_is_a", "receipt.txt#ex firm tofu", "tofu"))).toBe('"ex firm tofu" is a tofu');
    expect(describe(p("thing_found", "receipt.txt#total 26.66"))).toBe('"total 26.66" is worth keeping');
  });
});
