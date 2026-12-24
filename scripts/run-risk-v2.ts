import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { riskPlan } from "@/research/risk-v2-plan";

const id = randomUUID();
const runDir = join("data", "measurements", id);

mkdirSync(runDir, { recursive: true, mode: 0o700 });
writeFileSync(
  join(runDir, "plan.json"),
  `${JSON.stringify(riskPlan(), null, 2)}\n`,
  {
    mode: 0o600,
    flag: "wx",
  }
);

const result = spawnSync(
  "npm",
  ["exec", "--offline", "--", "playwright", "test", "--config", "playwright.risk-v2.config.ts"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      HUMANPASS_MEASUREMENT_RUN: id,
      HUMANPASS_PAIRED: "0",
      HUMANPASS_PAID: "0",
      HUMANPASS_AGENT: "0",
    },
  }
);

console.log(id);
process.exitCode = result.status ?? 1;
