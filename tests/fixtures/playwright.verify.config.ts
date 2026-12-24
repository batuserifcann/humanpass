import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/verification.spec.ts",
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3121",
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "pixel-5",
      use: { ...devices["Pixel 5"] },
    },
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3121",
    url: "http://127.0.0.1:3121",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
