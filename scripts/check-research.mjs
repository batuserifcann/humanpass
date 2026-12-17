// P28: local, synthetic verification of Can's code. No publishing or participant data.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const revision = () => git("rev-parse", "HEAD");
const clean = () => !git("status", "--porcelain");
const report = {
  commit: revision(), node: process.version, cleanAtStart: clean(),
  startedAt: new Date().toISOString(), synthetic: true, checks: [],
};

const checks = [
  ["run", "lint"],
  ["run", "typecheck"],
  ["test", "--", "--maxWorkers=2"],
  ["run", "test:contracts"],
  ["run", "test:research"],
];
for (const args of checks) {
  const start = performance.now();
  const result = spawnSync("npm", args, {
    stdio: "inherit", env: { ...process.env, HUMANPASS_CHECK_PYTHON: "1" },
  });
  report.checks.push({
    command: ["npm", ...args].join(" "), durationMs: Math.round(performance.now() - start),
    passed: result.status === 0,
  });
  if (result.status !== 0) break;
}
report.cleanAtEnd = clean();
report.sameRevision = revision() === report.commit;
report.passed = report.checks.length === checks.length && report.checks.every(check => check.passed);
const dir = ".sisyphus/evidence";
mkdirSync(dir, { recursive: true });
const output = dir + "/research-check.json";
writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(output);
if (!report.passed || !report.sameRevision) process.exitCode = 1;
