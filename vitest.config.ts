// one test run for the whole workspace: every package and app keeps its tests in its own test/ folder
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.{ts,tsx}", "apps/*/test/**/*.test.{ts,tsx}"],
    environment: "jsdom",
  },
});
