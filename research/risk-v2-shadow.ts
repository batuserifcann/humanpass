import type { DatabaseSync } from "node:sqlite";
import { readFrozenEvidence } from "@/lib/server/risk-v2-evidence";
import { requireShadow } from "@/lib/server/risk-v2-mode";
import { evaluateV2 } from "@/lib/risk/v2/evaluate";
import type { PastTask } from "@/lib/risk/v2/history";
import { STUDY_TASKS, type StudyTaskId } from "@/lib/study/contracts";

type V1State = "low_risk" | "needs_verification" | "insufficient_evidence";
type ShadowItem = {
  taskId: StudyTaskId | null;
  status: "ok" | "invalid";
  historyIncomplete: boolean;
  v1State: string | null;
  v1RequiresCheck: boolean | null;
  v1AppliedCheck: boolean | null;
  v2: ReturnType<typeof evaluateV2> | null;
};
type DecisionRow = {
  taskId: StudyTaskId | null;
  operationId: string | null;
  assessmentId: string | null;
  decisionJson: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isList(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function decisionState(text: unknown): V1State | null {
  if (typeof text !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed)) return null;
    const state = parsed.state;
    return state === "low_risk" || state === "needs_verification" || state === "insufficient_evidence"
      ? state
      : null;
  } catch {
    return null;
  }
}

function toDecisionRow(value: unknown): DecisionRow {
  const row = isRecord(value) ? value : {};
  return {
    taskId: STUDY_TASKS.find((id) => id === row.task_id) ?? null,
    operationId: typeof row.operation_id === "string" && row.operation_id ? row.operation_id : null,
    assessmentId: typeof row.assessment_id === "string" && row.assessment_id ? row.assessment_id : null,
    decisionJson: row.decision_json,
  };
}

function appliedCheck(db: DatabaseSync, taskId: StudyTaskId, assessmentId: string): boolean {
  if (taskId !== "sample_vote") return false;
  const table: unknown = db.prepare(
    "SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'study_challenges'",
  ).get();
  if (!isRecord(table)) return false;
  const hit: unknown = db.prepare(
    "SELECT 1 AS present FROM study_challenges WHERE assessment_id = ? LIMIT 1",
  ).get(assessmentId);
  return isRecord(hit);
}

export function shadowVisit(db: DatabaseSync, sessionId: string): ShadowItem[] {
  requireShadow();
  const session: unknown = db.prepare(
    "SELECT 1 AS present FROM study_sessions WHERE study_session_id = ? AND consent_active = 1",
  ).get(sessionId);
  if (!isRecord(session)) return [];
  const rawRows: unknown = db.prepare(
    "SELECT task_id, operation_id, assessment_id, decision_json FROM study_decisions_v1 WHERE study_session_id = ? ORDER BY rowid",
  ).all(sessionId);
  const out: ShadowItem[] = [];
  const past: PastTask[] = [];
  let incomplete = false;
  let expectedIndex = 0;
  for (const [order, value] of (isList(rawRows) ? rawRows : []).entries()) {
    const { taskId, operationId, assessmentId, decisionJson } = toDecisionRow(value);
    if (taskId !== null) {
      const taskIndex = STUDY_TASKS.indexOf(taskId);
      if (taskIndex !== expectedIndex) incomplete = true;
      expectedIndex = taskIndex + 1;
    }
    const evidence = operationId && assessmentId
      ? readFrozenEvidence(db, sessionId, operationId, assessmentId)
      : null;
    const hasDecision = decisionJson !== undefined;
    const state = hasDecision ? decisionState(decisionJson) : null;
    if (
      evidence === null || taskId === null || operationId === null || assessmentId === null ||
      (hasDecision && state === null)
    ) {
      out.push({
        taskId,
        status: "invalid",
        historyIncomplete: incomplete,
        v1State: null,
        v1RequiresCheck: null,
        v1AppliedCheck: null,
        v2: null,
      });
      incomplete = true;
      continue;
    }
    const boundary = evidence.boundary;
    out.push({
      taskId,
      status: "ok",
      historyIncomplete: incomplete,
      v1State: state,
      v1RequiresCheck: state === null ? null : state !== "low_risk",
      v1AppliedCheck: appliedCheck(db, taskId, assessmentId),
      v2: evaluateV2(evidence, order, [...past]),
    });
    if (taskId !== "sample_vote") {
      past.push({
        studySessionId: sessionId,
        operationId,
        taskId,
        completedAtMs: boundary.assessedAtMs,
        order,
        outcome: "none",
        observed: false,
        wrongAttempts: 0,
      });
    }
  }
  return out;
}
