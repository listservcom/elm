import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Header, Rail, Shell, TopBar, Workspace } from "../src";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function page() {
  return render(
    <Shell top={<TopBar title="lab" />} left={<Rail side="left" name="picks" title="games" />}>
      <Workspace header={<Header title="round" />} />
    </Shell>,
  );
}

describe("shell", () => {
  it("closes a rail to its toggle, and remembers it", () => {
    page();
    const rail = screen.getByRole("complementary", { name: "games" });
    expect(rail.dataset.open).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "close the rail" }));
    expect(rail.dataset.open).toBe("false");
    cleanup();
    page();
    expect(screen.getByRole("complementary", { name: "games" }).dataset.open).toBe("false");
  });

  it("hides and shows the top bar from its fab", () => {
    const { container } = page();
    const shell = container.querySelector(".elm-shell") as HTMLElement;
    expect(shell.dataset.top).toBe("open");
    fireEvent.click(screen.getByRole("button", { name: "hide the bar" }));
    expect(shell.dataset.top).toBe("closed");
  });
});
