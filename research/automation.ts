// Local, single-class systems experiment. No human/agent labels or learned thresholds.
import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { STUDY_TASKS, STUDY_TASK_VERSION, type AssessmentState } from "@/lib/study/contracts";
import { bindingHash, digest, payloadHash } from "@/lib/study/operation";
import { assess } from "@/lib/risk/score";
import { findDecision } from "@/lib/server/research-operations";
import { summarizeOperation } from "@/lib/study/server-features";
import { inspectVisit, type Visit } from "./pilot-integrity";
import { controllers, plan } from "./runners/scripted";

export const policy = { mode: "rules-v1", version: "rehearsal-v1", lowBelow: 0.2, verifyAt: 0.5 } as const;
export const seeds = [11, 29, 47, 83, 101] as const;
// Rotate starting controller across seeds to reduce order effects.
export const schedule = seeds.flatMap((seed, i) =>
  controllers.map((_, j) => ({ seed, family: controllers[(i + j) % controllers.length] }))
);
type Case = (typeof schedule)[number];
type Run = {
  source: string;
  controllerGroupId: string;
  seed: number;
  origin: string;
  status: string;
  studySessionId: string | null;
  taskVersion: number;
  costUSD: number;
  steps: { action: string }[];
};
type Task = { state: AssessmentState; durationMs: number | null; requestCount: number | null };
export type Result = Case & { completed: boolean; tasks: Task[]; vote: boolean; stepUp: boolean };

export function audit(db: DatabaseSync, expected: Case, run: Run, seen: Set<string>): Result {
  if (
    run.source !== "rehearsal" ||
    run.controllerGroupId !== expected.family ||
    run.seed !== expected.seed ||
    run.taskVersion !== STUDY_TASK_VERSION ||
    run.costUSD !== 0 ||
    !["completed", "failed", "timeout"].includes(run.status) ||
    run.origin !== (run.status === "completed" ? "scripted_bot" : "unknown")
  )
    throw new Error("RUN_MISMATCH");
  const result: Result = {
    ...expected,
    completed: run.status === "completed",
    tasks: [],
    vote: false,
    stepUp: false,
  };
  const id = run.studySessionId;
  if (!id && !result.completed) return result;
  if (!id || seen.has(id)) throw new Error("SESSION_MISMATCH");
  seen.add(id);
  const row = db
    .prepare(
      `SELECT visit_json, rejected FROM study_sessions, study_source
    WHERE study_session_id=? AND consent_active=1 AND source='rehearsal'`
    )
    .get(id);
  if (!row) throw new Error("SESSION_MISMATCH");
  const visit: Visit = JSON.parse(String(row.visit_json));
  const quality = inspectVisit(visit);
  if (
    visit.session.studySessionId !== id ||
    row.rejected !== 0 ||
    (!quality.ordered && (result.completed || visit.session.operations.length > 0))
  )
    throw new Error("INVALID_VISIT");
  for (const [i, op] of visit.session.operations.entries()) {
    const decision = findDecision(db, id, op.operationId);
    if (!decision && !result.completed) break;
    if (!decision || decision.task_id !== STUDY_TASKS[i] || op.taskId !== STUDY_TASKS[i])
      throw new Error("MISSING_DECISION");
    const stored = JSON.parse(String(decision.decision_json));
    const assessmentId = String(decision.assessment_id);
    const vote = op.taskId === "sample_vote";
    const binding = bindingHash({
      studySessionId: id,
      ...op,
      assessmentId,
      expiresAtMs: Number(decision.expires_at_ms),
      payloadHash: payloadHash(vote ? "a" : undefined),
    });
    const { evidence } = summarizeOperation(visit, op.operationId, stored.evidenceWindow.serverSeq.last);
    const replay = assess(
      { studySessionId: id, operationId: op.operationId, assessmentId, assessedAtMs: stored.assessedAtMs },
      evidence,
      policy
    );
    if (
      decision.binding_hash !== binding ||
      decision.decision_hash !== digest(String(decision.decision_json)) ||
      !isDeepStrictEqual(stored, replay)
    )
      throw new Error("DECISION_MISMATCH");
    result.tasks.push({
      state: replay.state,
      durationMs: evidence.features.durationMs,
      requestCount: evidence.features.requestCount,
    });
    if (decision.committed_at_ms !== null) {
      const commit = db
        .prepare("SELECT option_id FROM study_vote_commits_v1 WHERE assessment_id=?")
        .get(assessmentId);
      if (!vote || commit?.option_id !== "a") throw new Error("WRONG_COMMIT");
      result.vote = true;
      if (replay.state !== "low_risk") {
        const grant = db
          .prepare(
            `SELECT 1 FROM study_grants JOIN study_challenges USING(assessment_id)
          WHERE assessment_id=? AND binding_hash=? AND outcome='passed' AND consumed_at_ms=?`
          )
          .get(assessmentId, binding, decision.committed_at_ms);
        if (!grant) throw new Error("MISSING_GRANT");
        result.stepUp = true;
      }
    }
  }
  if (
    result.completed &&
    (!result.vote ||
      !isDeepStrictEqual(
        run.steps.map((s) => s.action),
        result.stepUp ? plan : plan.slice(0, -1)
      ))
  )
    throw new Error("INCOMPLETE_RUN");
  return result;
}

export function summarize(results: Result[]) {
  if (
    !isDeepStrictEqual(
      results.map(({ seed, family }) => ({ seed, family })),
      schedule
    )
  )
    throw new Error("INCOMPLETE_SCHEDULE");
  const median = (values: (number | null)[]) => {
    const xs = values.filter((x) => x !== null).sort((a, b) => a - b);
    return xs.length ? (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.floor(xs.length / 2)]) / 2 : null;
  };
  function group(rows: Result[]) {
    const tasks = rows.flatMap((r) => r.tasks);
    const durations = tasks.map((t) => t.durationMs);
    return {
      visits: rows.length,
      completed: rows.filter((r) => r.completed).length,
      expected: rows.length * STUDY_TASKS.length,
      decisions: tasks.length,
      low_risk: tasks.filter((t) => t.state === "low_risk").length,
      needs_verification: tasks.filter((t) => t.state === "needs_verification").length,
      insufficient_evidence: tasks.filter((t) => t.state === "insufficient_evidence").length,
      votes: rows.filter((r) => r.vote).length,
      verifiedVotes: rows.filter((r) => r.stepUp).length,
      medianDurationMs: median(durations),
      medianRequests: median(tasks.map((t) => t.requestCount)),
    };
  }
  return {
    protocol: "scripted-v1",
    policy,
    seeds,
    taskVersion: STUDY_TASK_VERSION,
    total: group(results),
    families: controllers.map((family) => ({ family, ...group(results.filter((r) => r.family === family)) })),
    byTask: STUDY_TASKS.map((taskId, i) => {
      const tasks = results.flatMap((r) => (r.tasks[i] ? [r.tasks[i]] : []));
      return { taskId, decisions: tasks.length, medianDurationMs: median(tasks.map((t) => t.durationMs)) };
    }),
  };
}
