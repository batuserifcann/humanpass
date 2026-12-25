import { defineConfig, devices } from "@playwright/test";
import { join } from "node:path";

const id = process.env.HUMANPASS_MEASUREMENT_RUN ?? "";
if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid HUMANPASS_MEASUREMENT_RUN");
const dir = join("data", "measurements", id);
const file = join(dir, "study.sqlite");
const baseURL = "http://127.0.0.1:3117";

export default defineConfig({
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  testDir: "./tests/e2e",
  testMatch: "measurement-*.spec.ts",
  outputDir: ".sisyphus/evidence/measurement",
  use: {
    baseURL,
    screenshot: "off",
    trace: "off",
    serviceWorkers: "block",
  },
  metadata: { file },
  projects:
    process.env.HUMANPASS_PAIRED === "1"
      ? [{ name: "desktop", testMatch: /measurement-paired\.spec\.ts$/, use: devices["Desktop Chrome"] }]
      : [
          {
            name: "desktop",
            testMatch: /measurement-(desktop|matrix)\.spec\.ts$/,
            use: devices["Desktop Chrome"],
          },
          { name: "mobile", testMatch: /measurement-(mobile|hybrid)\.spec\.ts$/, use: devices["Pixel 5"] },
        ],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 -p 3117",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      HUMANPASS_MEASUREMENTS: "1",
      HUMANPASS_STUDY_PHASE: "rehearsal",
      HUMANPASS_STUDY_DB: file,
      HUMANPASS_REVIEW: "local",
      HUMANPASS_BLIND: "0",
      HUMANPASS_G3: "",
      HUMANPASS_BENCH_ID: "",
      HUMANPASS_RISK_POLICY: JSON.stringify({
        mode: "rules-v1",
        version: "rehearsal-v1",
        lowBelow: 0.2,
        verifyAt: 0.5,
      }),
    },
  },
});
