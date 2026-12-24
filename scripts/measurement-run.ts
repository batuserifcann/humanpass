import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { schedule } from "@/research/automation";
import { sourceDigest } from "@/research/measurement-matrix";

const id = randomUUID();
const runDir = join("data", "measurements", id);

mkdirSync(runDir, { recursive: true, mode: 0o700 });
writeFileSync(
  join(runDir, "plan.json"),
  `${JSON.stringify({ source: sourceDigest(), schedule }, null, 2)}\n`,
  {
    mode: 0o600,
    flag: "wx",
  }
);

const result = spawnSync(
  "npm",
  ["exec", "--offline", "--", "playwright", "test", "--config", "playwright.measurement.config.ts"],
  {
    stdio: "inherit",
    env: { ...process.env, HUMANPASS_MEASUREMENT_RUN: id },
  }
);

console.log(id);
process.exitCode = result.status ?? 1;
