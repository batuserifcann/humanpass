// P28: local, synthetic verification of Can's code. No publishing or participant data.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const archive = !existsSync(".git") && existsSync("SOURCE_REVISION");
const revision = () => archive ? readFileSync("SOURCE_REVISION", "utf8").trim() : git("rev-parse", "HEAD");
if (!/^[0-9a-f]{40}$/.test(revision())) throw new Error("Geçersiz kaynak sürümü");
const clean = () => archive ? null : !git("status", "--porcelain");
const full = process.argv.includes("--full");
const report = {
  commit: revision(), archive, full, node: process.version, cleanAtStart: clean(),
  startedAt: new Date().toISOString(), synthetic: true, checks: [],
};

const checks = [
  ["run", "lint"],
  ["run", "typecheck"],
  ["test", "--", "--maxWorkers=2"],
  ["run", "test:contracts"],
  ["run", "test:research"],
];
if (full) checks.push(
  ["run", "test:lab"], ["run", "report:pilot"], ["run", "measure:risk"], ["run", "test:e2e"],
  ["run", "test:e2e:unconfigured"], ["run", "build"],
);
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
report.passed = report.sameRevision && report.checks.length === checks.length && report.checks.every(check => check.passed);
const dir = ".sisyphus/evidence";
mkdirSync(dir, { recursive: true });
const output = dir + "/research-check.json";
writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(output);
if (!report.passed || !report.sameRevision) process.exitCode = 1;
