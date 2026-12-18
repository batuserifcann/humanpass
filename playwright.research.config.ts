import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testPolicy } from "./tests/fixtures/research-db";

const run = process.env.HUMANPASS_RESEARCH_RUN;
if (!run || !/^[a-f0-9-]{36}$/.test(run)) throw new Error("Use npm run test:research");
const baseURL = "http://127.0.0.1:3114";
const file = join(tmpdir(), "hp-research-" + run, "fixture.sqlite");

export default defineConfig({
  workers: 1,
  testDir: "./tests/e2e",
  testMatch: "research-flow.spec.ts",
  outputDir: ".sisyphus/evidence/research-api",
  use: { baseURL },
  metadata: { file },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 -p 3114",
    url: baseURL + "/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      HUMANPASS_STUDY_DB: file,
      HUMANPASS_RISK_POLICY: testPolicy,
      NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS: "",
      NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: "",
      NEXT_PUBLIC_MONAD_RPC_URL: "http://127.0.0.1:9",
      MONAD_RPC_URL: "http://127.0.0.1:9",
      VERIFIER_PRIVATE_KEY: "",
    },
  },
});
