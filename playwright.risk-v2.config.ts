import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.measurement.config";

const desktop = baseConfig.projects?.find((project) => project.name === "desktop");
const mobile = baseConfig.projects?.find((project) => project.name === "mobile");

export default defineConfig({
  ...baseConfig,
  testMatch: /(measurement-matrix|risk-v2-matrix)\.spec\.ts$/,
  outputDir: ".sisyphus/evidence/risk-v2-run",
  projects: [
    {
      ...desktop,
      name: "desktop",
      testMatch: /(measurement-matrix|risk-v2-matrix)\.spec\.ts$/,
      grepInvert: /risk-v2-matrix\.spec\.ts.*touch(Keys)?-\d/,
    },
    {
      ...mobile,
      name: "mobile",
      testMatch: /risk-v2-matrix\.spec\.ts$/,
      grep: /risk-v2-matrix\.spec\.ts.*touch(Keys)?-\d/,
    },
  ],
});
