import { defineConfig } from "@playwright/test";

// One app instance at a time: it keeps a single-instance lock.
export default defineConfig({
  testDir: ".",
  outputDir: "../test-results",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { screenshot: "only-on-failure" },
});
