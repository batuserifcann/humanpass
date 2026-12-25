import { defineConfig, devices } from "@playwright/test";
import { join } from "node:path";
import base from "../../playwright.measurement.config";

export default defineConfig({
  ...base,
  testDir: join(process.cwd(), "tests/e2e"),
  testMatch: "risk-v2-privacy.spec.ts",
  projects: [
    {
      name: "desktop",
      testMatch: /risk-v2-privacy\.spec\.ts$/,
      use: devices["Desktop Chrome"],
    },
  ],
  metadata: base.metadata,
  webServer: base.webServer,
});
