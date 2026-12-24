import { readFileSync, realpathSync, statSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { join, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { requireShadow } from "@/lib/server/risk-v2-mode";
import { transaction } from "@/lib/server/research-operations";
import { riskPlan } from "@/research/risk-v2-plan";
import { riskReport } from "@/research/risk-v2-report";

function fail(): never {
  throw new Error("report");
}

function isRow(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function main(): void {
  const id = process.argv[2];
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) fail();
  const env = process.env;
  if (env.HUMANPASS_RISK_MODE !== "shadow" || env.HUMANPASS_STUDY_PHASE !== "rehearsal" || env.HUMANPASS_MEASUREMENTS !== "1") fail();
  const dir = join("data", "measurements", id);
  const dbPath = join(dir, "study.sqlite");
  env.HUMANPASS_RESEARCH_RUN = id;
  env.HUMANPASS_STUDY_DB = dbPath;
  requireShadow();
  const runReal = realpathSync(dir);
  if (runReal !== join(realpathSync(join("data", "measurements")), id)) fail();
  const planReal = realpathSync(join(dir, "plan.json"));
  const dbReal = realpathSync(dbPath);
  if (![planReal, dbReal].every((p) => p.startsWith(runReal + sep) && statSync(p).isFile())) fail();

  const plan: unknown = JSON.parse(readFileSync(planReal, "utf8"));
  const expected = riskPlan();
  if (isRow(plan) && plan.source !== expected.source) throw new Error("SOURCE_MISMATCH");
  if (!isDeepStrictEqual(plan, expected)) throw new Error("PLAN_MISMATCH");

  const capture = process.argv[3] === "--capture";
  const db = new DatabaseSync(dbReal, { readOnly: !capture });
  try {
    const meta: unknown = db.prepare("SELECT source FROM study_source").all();
    if (!Array.isArray(meta) || meta.length !== 1 || !isRow(meta[0]) || meta[0].source !== "rehearsal") fail();
    const report = capture
      ? transaction(db, () => riskReport(db, runReal, expected, true))
      : riskReport(db, runReal, expected, false);
    process.stdout.write(JSON.stringify(report) + "\n");
    if (report.errors > 0 || report.matched !== 150) process.exitCode = 1;
  } finally {
    db.close();
  }
}

try {
  main();
} catch (e) {
  const msg = e instanceof Error && (e.message === "SOURCE_MISMATCH" || e.message === "PLAN_MISMATCH") ? e.message : "report";
  process.stderr.write(msg + "\n");
  process.exitCode = 1;
}
