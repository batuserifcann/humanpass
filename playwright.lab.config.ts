import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = process.env.HUMANPASS_RESEARCH_RUN;
if (!run || !/^[a-f0-9-]{36}$/.test(run)) throw new Error("Use npm run test:lab");
const production = process.env.HUMANPASS_LAB_PRODUCTION === "1";
const baseURL = "http://127.0.0.1:3116";
const file = join(tmpdir(), (production ? "hp-lab-production-" : "hp-lab-") + run, "study.sqlite");

export default defineConfig({
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15000 },
  testDir: "./tests/e2e",
  testMatch: "research-lab.spec.ts",
  outputDir: production ? ".sisyphus/evidence/lab-production" : ".sisyphus/evidence/lab",
  use: {
    baseURL,
    screenshot: "only-on-failure",
    serviceWorkers: production ? "block" : "allow",
  },
  metadata: { file },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 5"] },
  ],
  webServer: {
    command: production
      ? "npm run start -- --hostname 127.0.0.1 -p 3116"
      : "npm run dev -- --hostname 127.0.0.1 -p 3116",
    url: baseURL + "/research",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      HUMANPASS_STUDY_PHASE: "rehearsal",
      HUMANPASS_STUDY_DB: file,
      HUMANPASS_REVIEW: "local",
      HUMANPASS_BLIND: "0",
      HUMANPASS_RISK_POLICY: JSON.stringify({
        mode: "rules-v1",
        version: production ? "rehearsal-v1" : "lab-test",
        lowBelow: 0.2,
        verifyAt: 0.5,
      }),
    },
  },
});
