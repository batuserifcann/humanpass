import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { audit, schedule, summarize, type Result } from "@/research/automation";
import { breakdown } from "@/research/measurement-breakdown";
import { auditMeasurements } from "@/research/measurement-audit";
import { sourceDigest } from "@/research/measurement-matrix";
import { coverage, type MeasurementRow } from "@/research/measurement-report";

type JsonRecord = Record<string, unknown>;
type RunInput = Parameters<typeof audit>[2];
type Case = (typeof schedule)[number];
type Timings = { events: number[]; measurements: number[]; assess: number[] };
type FileRead = { status: "ok"; value: unknown } | { status: "missing" } | { status: "bad" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOSS_REASONS = ["missing", "oversize", "network", "timeout", "rejected", "visit_limit"] as const;
type LossReason = (typeof LOSS_REASONS)[number];
type AuditedRow = ReturnType<typeof auditMeasurements>[number];
const SCENARIO_NAMES = [
  "desktopDrag",
  "desktopScroll",
  "mobileTap",
  "mobileScroll",
  "mixed",
  "turns",
] as const;

function isLossReason(value: unknown): value is LossReason {
  return typeof value === "string" && (LOSS_REASONS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasCode(error: unknown, code: string): boolean {
  return isRecord(error) && error.code === code;
}

function readJsonFile(file: string): FileRead {
  try {
    const text = readFileSync(file, "utf8");
    try {
      return { status: "ok", value: JSON.parse(text) as unknown };
    } catch {
      return { status: "bad" };
    }
  } catch (error) {
    return { status: hasCode(error, "ENOENT") ? "missing" : "bad" };
  }
}

function readOperationId(file: string): string | null {
  const read = readJsonFile(file);
  if (read.status === "ok") {
    if (typeof read.value === "string" && read.value.length > 0) return read.value;
    if (
      isRecord(read.value) &&
      typeof read.value.operationId === "string" &&
      read.value.operationId.length > 0
    ) {
      return read.value.operationId;
    }
    return null;
  }
  if (read.status === "missing") return null;
  try {
    const text = readFileSync(file, "utf8").trim();
    return text.length > 0 && !/\s/.test(text) ? text : null;
  } catch {
    return null;
  }
}

function readManifest(dir: string, name: string): FileRead {
  const direct = readJsonFile(join(dir, `${name}.json`));
  return direct.status === "missing" ? readJsonFile(join(dir, "manifests", `${name}.json`)) : direct;
}

function parseRun(value: unknown): RunInput | null {
  const raw = isRecord(value) && "run" in value ? value.run : value;
  if (!isRecord(raw)) return null;
  const { source, controllerGroupId, seed, origin, status, studySessionId, taskVersion, costUSD, steps } =
    raw;
  if (
    typeof source !== "string" ||
    typeof controllerGroupId !== "string" ||
    typeof seed !== "number" ||
    typeof origin !== "string" ||
    typeof status !== "string" ||
    !(studySessionId === null || typeof studySessionId === "string") ||
    typeof taskVersion !== "number" ||
    typeof costUSD !== "number" ||
    !Array.isArray(steps)
  )
    return null;
  const parsedSteps: { action: string }[] = [];
  for (const step of steps) {
    if (!isRecord(step) || typeof step.action !== "string") return null;
    parsedSteps.push({ action: step.action });
  }
  return {
    source,
    controllerGroupId,
    seed,
    origin,
    status,
    studySessionId,
    taskVersion,
    costUSD,
    steps: parsedSteps,
  };
}

function emptyResult(expected: Case): Result {
  return { ...expected, completed: false, tasks: [], vote: false, stepUp: false };
}

function isDurations(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => typeof item === "number" && Number.isFinite(item) && item >= 0)
  );
}

function parseTimings(value: unknown): Timings | null {
  if (!isRecord(value)) return null;
  const { events, measurements, assess } = value;
  if (!isDurations(events) || !isDurations(measurements) || !isDurations(assess)) return null;
  if (events.length < 3 || measurements.length !== 3 || assess.length < 3) return null;
  return { events, measurements, assess };
}

function timingAggregate(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const nearest = (p: number) =>
    sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p * sorted.length) / 100) - 1))] ?? null;
  return { count: sorted.length, p50: nearest(50), p95: nearest(95) };
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) out[key] = sortJson(value[key]);
    return out;
  }
  return value;
}

export function main(argv: string[] = process.argv.slice(2), cwd: string = process.cwd()): number {
  if (argv.length !== 1 || !UUID_RE.test(argv[0])) {
    console.error("usage: report-measurements <uuid>");
    return 2;
  }
  const dir = join(cwd, "data", "measurements", argv[0]);

  try {
    const planRead = readJsonFile(join(dir, "plan.json"));
    let planSource: string | null = null;
    if (planRead.status === "ok" && isRecord(planRead.value) && typeof planRead.value.source === "string") {
      planSource = planRead.value.source;
    }
    const planScheduleOk =
      planRead.status === "ok" &&
      isRecord(planRead.value) &&
      JSON.stringify(planRead.value.schedule) === JSON.stringify(schedule);
    const measuredSource = sourceDigest();
    const planInvalid = planSource === null || !planScheduleOk;
    const sourceMismatch = !planInvalid && planSource !== measuredSource;

    const sqlite = process.getBuiltinModule("node:sqlite");
    if (!sqlite) throw new Error("node:sqlite unavailable");
    const db = new sqlite.DatabaseSync(join(dir, "study.sqlite"), { readOnly: true });

    const seen = new Set<string>();
    const results: Result[] = [];
    const measurementRows: MeasurementRow[] = [];
    const matrixRows: (AuditedRow & { scenario: string })[] = [];
    const missingPackets: Record<LossReason, number> = {
      missing: 0,
      oversize: 0,
      network: 0,
      timeout: 0,
      rejected: 0,
      visit_limit: 0,
    };
    let rowsWithHistory = 0;
    let missingManifest = 0;
    let badManifest = 0;
    let measurementErrors = 0;
    let failedTests = 0;
    const timingSamples: Timings = { events: [], measurements: [], assess: [] };
    const supplementalRows: ReturnType<typeof auditMeasurements> = [];
    const supplementalBySession = new Map<string, AuditedRow>();
    const scenarioRows: (AuditedRow & { scenario: string })[] = [];
    const scenarioIds = new Set<string>();
    const scenarioSessions = new Set<string>();
    let supplementalVerified = 0;
    let supplementalVisits = -1;

    try {
      for (const expected of schedule) {
        const name = `${expected.family}-${expected.seed}`;
        const manifest = readManifest(dir, name);
        if (manifest.status === "missing") {
          missingManifest += 1;
          results.push(emptyResult(expected));
          continue;
        }
        const run = manifest.status === "ok" ? parseRun(manifest.value) : null;
        if (!run) {
          badManifest += 1;
          results.push(emptyResult(expected));
          continue;
        }
        let timings: Timings | null = null;
        if (run.status === "completed") {
          const direct = readJsonFile(join(dir, `${name}.json`));
          timings =
            direct.status === "ok" && isRecord(direct.value) ? parseTimings(direct.value.timings) : null;
          if (!timings) {
            badManifest += 1;
            results.push(emptyResult(expected));
            continue;
          }
        }
        let audited: Result;
        try {
          audited = audit(db, expected, run, seen);
        } catch {
          badManifest += 1;
          results.push(emptyResult(expected));
          continue;
        }
        results.push(audited);
        if (run.status !== "completed" || !audited.completed) failedTests += 1;
        if (timings) {
          timingSamples.events.push(...timings.events);
          timingSamples.measurements.push(...timings.measurements);
          timingSamples.assess.push(...timings.assess);
        }
        if (run.studySessionId !== null) {
          try {
            const rows = auditMeasurements(db, run.studySessionId);
            measurementRows.push(...rows);
            matrixRows.push(...rows.map((row) => ({ ...row, scenario: expected.family })));
            rowsWithHistory += Math.max(0, rows.length - 1);
          } catch {
            measurementErrors += 1;
          }
        }
      }
      const cutoffLossRows = db
        .prepare(
          "SELECT c.loss AS loss, COUNT(*) AS n FROM study_measurement_cutoffs_v2 c JOIN study_decisions_v1 d USING(assessment_id) WHERE c.seq = 0 GROUP BY c.loss"
        )
        .all();
      for (const row of cutoffLossRows) {
        if (isLossReason(row.loss)) missingPackets[row.loss] += Number(row.n);
      }
      if (
        failedTests === 0 &&
        results.length === schedule.length &&
        results.every((result) => result.completed)
      ) {
        try {
          const extraIds = db
            .prepare("SELECT study_session_id FROM study_sessions WHERE consent_active=1")
            .all()
            .map((row) => row.study_session_id)
            .filter((id): id is string => typeof id === "string" && !seen.has(id));
          supplementalVisits = extraIds.length;
          for (const id of extraIds) {
            try {
              const rows = auditMeasurements(db, id);
              if (rows.length === 1 && rows[0]?.task === "catalog_search") {
                supplementalVerified += 1;
                supplementalRows.push(...rows);
                const row = rows[0];
                if (row) supplementalBySession.set(id, row);
              }
            } catch {
              // Fail closed for unverified supplemental visits.
            }
          }
        } catch {
          // Enumeration failure leaves supplementalVisits at -1 (fail closed).
        }
      }
      for (const name of SCENARIO_NAMES) {
        const fileName = `scenario-${name}.json`;
        const operationId = readOperationId(join(dir, fileName));
        if (!operationId || scenarioIds.has(operationId)) continue;
        try {
          const matches = db
            .prepare("SELECT m.study_session_id AS id FROM study_measurements_v2 m WHERE m.operation_id = ?")
            .all(operationId)
            .map((row) => row.id)
            .filter((id): id is string => typeof id === "string");
          if (matches.length !== 1) continue;
          const sessionId = matches[0];
          if (!sessionId || scenarioSessions.has(sessionId)) continue;
          const row = supplementalBySession.get(sessionId);
          if (!row) continue;
          scenarioIds.add(operationId);
          scenarioSessions.add(sessionId);
          scenarioRows.push({ ...row, scenario: name });
        } catch {
          // Fail closed when operation cannot be matched in DB.
        }
      }
    } finally {
      db.close();
    }

    const countRows = (pred: (row: (typeof supplementalRows)[number]) => boolean) =>
      supplementalRows.filter(pred).length;
    const supplemental = {
      verified: supplementalVerified,
      coverage: coverage(supplementalRows),
      motion: countRows((r) => r.summary.moves > 0),
      drag: countRows((r) => r.summary.drag > 0),
      turns: countRows((r) => r.summary.turns > 0),
      acceleration: countRows((r) => r.summary.accelerations.length > 0),
      scroll: countRows((r) => r.summary.scrolls > 0),
      touch: countRows((r) => r.summary.quality.touch === "measured"),
      mixed: countRows((r) => r.summary.sequence.transitions.length >= 2),
      breakdown: breakdown(
        scenarioRows,
        SCENARIO_NAMES.flatMap((scenario) =>
          STUDY_TASKS.filter((task) => task === "catalog_search").map((task) => ({ task, scenario }))
        )
      ),
      missing: SCENARIO_NAMES.length - scenarioRows.length,
    };
    const supplementalOk =
      supplementalVisits === 6 &&
      supplemental.verified === 6 &&
      supplemental.missing === 0 &&
      new Set(scenarioRows.map((r) => r.scenario)).size === 6 &&
      scenarioIds.size === 6 &&
      scenarioSessions.size === 6 &&
      supplemental.motion >= 2 &&
      supplemental.drag >= 1 &&
      supplemental.turns >= 2 &&
      supplemental.acceleration >= 1 &&
      supplemental.scroll >= 2 &&
      supplemental.touch >= 3 &&
      supplemental.mixed >= 2;

    const failures = {
      failedTests,
      missingManifest,
      badManifest,
      measurementErrors,
      supplemental: supplementalOk ? 0 : 1,
      plan: planInvalid ? 1 : 0,
      sourceMismatch: sourceMismatch ? 1 : 0,
      total: 0,
    };
    failures.total =
      failures.missingManifest +
      failures.badManifest +
      failures.measurementErrors +
      failures.supplemental +
      failures.plan +
      failures.sourceMismatch +
      failedTests;

    const plan = schedule.flatMap((s) => STUDY_TASKS.map((task) => ({ task, scenario: s.family })));
    const report = {
      protocol: "measurements-v2",
      source: { plan: planSource, measured: measuredSource, matches: planSource === measuredSource },
      failures,
      summary: summarize(results),
      coverage: coverage(measurementRows),
      breakdown: breakdown(matrixRows, plan),
      missingPackets,
      rowsWithHistory,
      supplemental,
      timings: {
        events: timingAggregate(timingSamples.events),
        measurements: timingAggregate(timingSamples.measurements),
        assess: timingAggregate(timingSamples.assess),
      },
    };
    const sorted = sortJson(report);
    const output = `${JSON.stringify(sorted, null, 2)}\n`;
    const reportPath = join(dir, "report.json");

    try {
      writeFileSync(reportPath, output, { encoding: "utf8", flag: "wx", mode: 0o600 });
    } catch (error) {
      if (!hasCode(error, "EEXIST")) throw error;
      let same = false;
      try {
        same =
          JSON.stringify(sortJson(JSON.parse(readFileSync(reportPath, "utf8")) as unknown)) ===
          JSON.stringify(sorted);
      } catch {
        same = false;
      }
      if (!same) {
        console.error("report.json does not match replay");
        return 1;
      }
    }

    process.stdout.write(output);
    return failures.total > 0 ||
      results.some((result) => !result.completed) ||
      measurementRows.length !== schedule.length * 3
      ? 1
      : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "report failed");
    return 1;
  }
}

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  process.exitCode = main();
}
