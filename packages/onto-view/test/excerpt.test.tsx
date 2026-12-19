import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Excerpt } from "../src/ThingCard";

afterEach(cleanup);
const receipt = ["CORNER MARKET", "", "ORG BANANAS 2.1LB   1.89", "EX FIRM TOFU 14OZ   2.49", "OAT MILK 64OZ   4.99", "TOTAL 9.37"].join("\n");

describe("excerpt", () => {
  it("marks the thing's words, whatever their case, with the lines around them", () => {
    const { container } = render(<Excerpt text={receipt} words="ex firm tofu 14oz" around={1} />);
    expect(container.querySelector("mark")?.textContent).toBe("EX FIRM TOFU 14OZ");
    expect(container.textContent).toContain("ORG BANANAS");
    expect(container.textContent).not.toContain("CORNER MARKET");
  });

  it("shows the whole text unmarked when the words are not in it as written", () => {
    const { container } = render(<Excerpt text={receipt} words="a block of tofu" />);
    expect(container.querySelector("mark")).toBeNull();
    expect(container.textContent).toContain("CORNER MARKET");
  });
});
