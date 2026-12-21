import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  workers: 2,
  testMatch: "unconfigured.spec.ts",
  testDir: "./tests/e2e",
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:3100",
    screenshot: "only-on-failure",
    trace: "on-first-retry"
  },
  outputDir: ".sisyphus/evidence/playwright-artifacts",
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 -p 3100",
    env: {
      HUMANPASS_STUDY_DB: "",
      HUMANPASS_RISK_POLICY: "",
      HUMANPASS_BENCH_ID: "",
    },
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 120_000
  },
  projects: [
    {
      name: "desktop-chrome",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 5"], viewport: { width: 390, height: 844 } }
    }
  ]
});
