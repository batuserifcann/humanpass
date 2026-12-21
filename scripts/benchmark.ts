import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { audit, policy, schedule, summarize } from "@/research/automation";
import { digest } from "@/lib/study/operation";

const replay = process.argv[2];
const id = replay ?? randomUUID();
if (!/^[a-f0-9-]{36}$/.test(id) || process.argv.length > 3) throw new Error("INVALID_BENCHMARK_ID");
const dir = join("data/benchmarks", id);
const file = join(dir, "study.sqlite");
const report = join(dir, "report.json");
const write = (name: string, value: unknown) =>
  writeFileSync(name, JSON.stringify(value, null, 2) + "\n", { mode: 0o600, flag: "wx" });
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
function revision() {
  if (!existsSync(".git")) return readFileSync("SOURCE_REVISION", "utf8").trim();
  if (git("status", "--porcelain")) throw new Error("Commit changes before collecting evidence");
  return git("rev-parse", "HEAD");
}

async function collect(commit: string) {
  mkdirSync("data/benchmarks", { recursive: true, mode: 0o700 });
  mkdirSync(dir, { mode: 0o700 });
  const env = {
    ...process.env,
    HUMANPASS_BENCH_ID: id,
    HUMANPASS_STUDY_DB: file,
    HUMANPASS_STUDY_PHASE: "rehearsal",
    HUMANPASS_RISK_POLICY: JSON.stringify(policy),
    HUMANPASS_REVIEW: "",
    HUMANPASS_BLIND: "0",
    HUMANPASS_G3: "",
    HUMANPASS_HEADED: "0",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS: "",
    NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: "",
    NEXT_PUBLIC_MONAD_RPC_URL: "http://127.0.0.1:9",
    MONAD_RPC_URL: "http://127.0.0.1:9",
    VERIFIER_PRIVATE_KEY: "",
  };
  console.log("Deney", id, commit);
  write(join(dir, "plan.json"), {
    commit,
    schedule,
    policy,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    started: new Date().toISOString(),
  });
  execFileSync("npm", ["run", "build"], { env, stdio: "inherit" });
  const server = spawn(
    process.execPath,
    [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "-p", "3115"],
    { env, stdio: ["ignore", "pipe", "inherit"] }
  );
  const exit = once(server, "exit");
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("LAB_TIMEOUT")), 60000);
      server.stdout.on("data", (chunk) => {
        if (chunk.toString().includes("Ready in")) {
          clearTimeout(timer);
          resolve();
        }
      });
      server.once("exit", () => {
        clearTimeout(timer);
        reject(new Error("LAB_EXIT"));
      });
    });
    for (const { family, seed } of schedule) {
      console.log(family, seed);
      const child = spawnSync("npm", ["run", "-s", "study:run", "--", family, String(seed)], {
        env,
        stdio: "inherit",
      });
      if (child.error || !existsSync(join(dir, family + "-" + seed + ".json")))
        throw new Error("MISSING_LOG");
    }
  } finally {
    server.kill("SIGTERM");
    await exit;
  }
  if (revision() !== commit) throw new Error("SOURCE_CHANGED");
}

async function main() {
  const commit = revision();
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("INVALID_REVISION");
  if (!replay) await collect(commit);
  const plan = readFileSync(join(dir, "plan.json"), "utf8");
  const saved = JSON.parse(plan);
  if (
    saved.commit !== commit ||
    JSON.stringify(saved.schedule) !== JSON.stringify(schedule) ||
    JSON.stringify(saved.policy) !== JSON.stringify(policy)
  )
    throw new Error("PLAN_MISMATCH");
  const hash = createHash("sha256").update(plan).update(readFileSync(file));
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const seen = new Set<string>();
    const results = schedule.map((c) => {
      const raw = readFileSync(join(dir, c.family + "-" + c.seed + ".json"), "utf8");
      hash.update(digest(raw));
      return audit(db, c, JSON.parse(raw), seen);
    });
    if (db.prepare("SELECT count(*) AS n FROM study_sessions").get()?.n !== seen.size)
      throw new Error("UNMATCHED_SESSION");
    const summary = { commit, evidenceSha256: hash.digest("hex"), ...summarize(results) };
    if (replay) {
      if (JSON.stringify(JSON.parse(readFileSync(report, "utf8"))) !== JSON.stringify(summary))
        throw new Error("REPORT_MISMATCH");
    } else write(report, summary);
    console.log(report, summary.evidenceSha256);
    console.table(summary.families);
    console.table(summary.total);
    if (summary.total.completed !== schedule.length) process.exitCode = 1;
  } finally {
    db.close();
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
