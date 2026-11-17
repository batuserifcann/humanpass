import { defineConfig, devices } from "@playwright/test";

const unconfigured = process.env.HUMANPASS_E2E_UNCONFIGURED === "1";

export default defineConfig({
  workers: 2,
  testMatch: unconfigured ? "unconfigured.spec.ts" : "demo.spec.ts",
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
      NEXT_PUBLIC_E2E_MOCKS: unconfigured ? "" : "1",
      NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: "",
      NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS: unconfigured ? "" : "0x1234567890abcdef1234567890abcdef12345678",
      NEXT_PUBLIC_MONAD_RPC_URL: unconfigured ? "http://127.0.0.1:9" : "http://127.0.0.1:3100/api/e2e/rpc",
      MONAD_RPC_URL: "http://127.0.0.1:9",
      VERIFIER_PRIVATE_KEY: "",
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
