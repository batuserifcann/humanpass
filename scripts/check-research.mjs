// P28: local, synthetic verification of Can's code. No publishing or participant data.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
let full = false;
for (const arg of args) {
  if (arg !== "--full") {
    console.error(`Bilinmeyen argüman: ${arg}`);
    process.exit(1);
  }
  if (full) {
    console.error("--full yalnızca bir kez kullanılabilir");
    process.exit(1);
  }
  full = true;
}

const git = (...gitArgs) => execFileSync("git", gitArgs, { encoding: "utf8" }).trim();
const archive = !existsSync(".git") && existsSync("SOURCE_REVISION");
const revision = () => archive ? readFileSync("SOURCE_REVISION", "utf8").trim() : git("rev-parse", "HEAD");
if (!/^[0-9a-f]{40}$/.test(revision())) throw new Error("Geçersiz kaynak sürümü");
const clean = () => archive ? null : !git("status", "--porcelain");
const report = {
  commit: revision(), archive, full, node: process.version, cleanAtStart: clean(),
  startedAt: new Date().toISOString(), synthetic: true, checks: [],
};

const checks = [
  ["run", "lint"],
  ["run", "typecheck"],
  ["test", "--", "--maxWorkers=2"],
  ["run", "test:research"],
];
if (full) checks.push(
  ["run", "test:lab"], ["run", "report:pilot"], ["run", "measure:risk"],
  ["run", "test:e2e:unconfigured"], ["run", "build"],
);
for (const checkArgs of checks) {
  const start = performance.now();
  const result = spawnSync("npm", checkArgs, {
    stdio: "inherit", env: { ...process.env, HUMANPASS_CHECK_PYTHON: "1" },
  });
  report.checks.push({
    command: ["npm", ...checkArgs].join(" "), durationMs: Math.round(performance.now() - start),
    passed: result.status === 0, exitCode: result.status, signal: result.signal,
  });
  if (result.status !== 0) break;
}
report.cleanAtEnd = clean();
report.sameRevision = revision() === report.commit;
const cleanFullRun = archive || !full ||
  (report.cleanAtStart === true && report.cleanAtEnd === true);
report.passed = report.sameRevision && cleanFullRun &&
  report.checks.length === checks.length && report.checks.every(check => check.passed);
const dir = ".sisyphus/evidence";
const runs = dir + "/checks";
mkdirSync(runs, { recursive: true });
const output = dir + "/research-check.json";
const json = JSON.stringify(report, null, 2) + "\n";
writeFileSync(output, json);
const stamp = report.startedAt.replace(/[:.]/g, "-");
let snapshot = `${runs}/${stamp}-${process.pid}.json`;
for (let index = 1; existsSync(snapshot); index += 1) snapshot = `${runs}/${stamp}-${process.pid}-${index}.json`;
writeFileSync(snapshot, json);
console.log(output);
if (!report.passed || !report.sameRevision) process.exitCode = 1;
