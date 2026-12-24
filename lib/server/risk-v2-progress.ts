import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { bindingHash, digest, payloadHash, VOTE_OPTIONS, type OperationBinding } from "@/lib/study/operation";
import { StudyError } from "@/lib/server/research-operations";

type Recommendation = "pass" | "observe" | "verify";
type Outcome = "passed" | "failed" | "cancelled" | "expired" | "technical";

export function nonVotePayloadHash(task: "catalog_search" | "synthetic_form"): string {
  const value = task === "catalog_search" ? "M42" : ["Mavi", 2];
  return digest(JSON.stringify(["study-payload-v1", value]));
}

export function prepareProgress(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_progress_v2 (
      assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
      study_session_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      binding_hash TEXT NOT NULL,
      recommendation TEXT NOT NULL CHECK(recommendation IN ('pass','observe','verify')),
      state TEXT NOT NULL CHECK(state IN ('ready','pending','passed','completed','failed','cancelled','expired','technical')),
      grant_hash TEXT,
      finished_at_ms INTEGER,
      completed_at_ms INTEGER,
      UNIQUE (study_session_id, task_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS study_progress_v2_visit
      ON study_progress_v2(study_session_id, task_id, state);
  `);
}

export function visitStopped(db: DatabaseSync, sessionId: string): boolean {
  return Boolean(db.prepare(
    "SELECT 1 FROM study_progress_v2 WHERE study_session_id = ? AND state = 'failed' LIMIT 1",
  ).get(sessionId));
}

function requireContext(db: DatabaseSync, op: OperationBinding, now: number): void {
  if (!db.isTransaction) throw new StudyError(503, "TRANSACTION_REQUIRED");
  if (!Number.isSafeInteger(now) || now < 0) throw new StudyError(400, "INVALID_TIME");
  const taskId = op.taskId;
  if (taskId !== "sample_vote" &&
      ((taskId !== "catalog_search" && taskId !== "synthetic_form") ||
        op.payloadHash !== nonVotePayloadHash(taskId))) {
    throw new StudyError(400, "INVALID_PAYLOAD");
  }
  if (!Number.isSafeInteger(op.expiresAtMs) || op.expiresAtMs <= now) {
    throw new StudyError(410, "ASSESSMENT_EXPIRED");
  }
  const session = db.prepare(
    "SELECT consent_active, expires_at_ms FROM study_sessions WHERE study_session_id = ?",
  ).get(op.studySessionId);
  if (!session || session.consent_active !== 1 ||
      typeof session.expires_at_ms !== "number" || session.expires_at_ms <= now) {
    throw new StudyError(403, "VISIT_UNAVAILABLE");
  }
  const row = db.prepare(`
    SELECT study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash, expires_at_ms
    FROM study_decisions_v1 WHERE assessment_id = ?
  `).get(op.assessmentId);
  if (!row || row.study_session_id !== op.studySessionId || row.operation_id !== op.operationId ||
      row.assessment_id !== op.assessmentId || row.task_id !== op.taskId ||
      row.payload_hash !== op.payloadHash || row.binding_hash !== bindingHash(op) ||
      row.expires_at_ms !== op.expiresAtMs) {
    throw new StudyError(409, "OPERATION_MISMATCH");
  }
  if (visitStopped(db, op.studySessionId)) throw new StudyError(409, "VISIT_STOPPED");
}

function readProgress(db: DatabaseSync, assessmentId: string) {
  return db.prepare(`
    SELECT binding_hash, recommendation, state, grant_hash
    FROM study_progress_v2 WHERE assessment_id = ?
  `).get(assessmentId);
}

export function startProgress(db: DatabaseSync, op: OperationBinding,
  recommendation: Recommendation, now: number): void {
  requireContext(db, op, now);
  const existing = readProgress(db, op.assessmentId);
  if (existing) {
    if (existing.binding_hash !== bindingHash(op) || existing.recommendation !== recommendation) {
      throw new StudyError(409, "PROGRESS_CONFLICT");
    }
    return;
  }
  const rank = STUDY_TASKS.indexOf(op.taskId);
  if (rank < 0) throw new StudyError(400, "INVALID_TASK");
  for (const earlier of STUDY_TASKS.slice(0, rank)) {
    const done = db.prepare(`SELECT 1 FROM study_progress_v2
      WHERE study_session_id = ? AND task_id = ? AND state = 'completed' LIMIT 1`)
      .get(op.studySessionId, earlier);
    if (!done) throw new StudyError(409, "ORDER_VIOLATION");
  }
  const state = recommendation === "verify" ? "pending" : "ready";
  db.prepare(`INSERT INTO study_progress_v2
    (assessment_id, study_session_id, task_id, binding_hash, recommendation, state)
    VALUES (?, ?, ?, ?, ?, ?)`)
    .run(op.assessmentId, op.studySessionId, op.taskId, bindingHash(op), recommendation, state);
}

export function finishProgress(db: DatabaseSync, op: OperationBinding,
  outcome: Outcome, now: number): string | undefined {
  requireContext(db, op, now);
  const row = readProgress(db, op.assessmentId);
  if (!row || row.binding_hash !== bindingHash(op)) throw new StudyError(409, "PROGRESS_REQUIRED");
  if (row.state !== "pending") throw new StudyError(409, "INVALID_PROGRESS_STATE");
  const grant = outcome === "passed" ? randomBytes(32).toString("base64url") : undefined;
  const result = db.prepare(`UPDATE study_progress_v2
    SET state = ?, grant_hash = ?, finished_at_ms = ?
    WHERE assessment_id = ? AND state = 'pending'`)
    .run(outcome, grant ? digest(grant) : null, now, op.assessmentId);
  if (result.changes !== 1) throw new StudyError(409, "INVALID_PROGRESS_STATE");
  return grant;
}

export function completeProgress(db: DatabaseSync, op: OperationBinding, now: number, grant?: string): void {
  requireContext(db, op, now);
  const row = readProgress(db, op.assessmentId);
  if (!row || row.binding_hash !== bindingHash(op)) throw new StudyError(409, "PROGRESS_REQUIRED");
  if (row.state !== "ready" && row.state !== "passed") {
    throw new StudyError(409, "INVALID_PROGRESS_STATE");
  }
  if (row.state === "passed" && (!grant || typeof row.grant_hash !== "string" || digest(grant) !== row.grant_hash)) {
    throw new StudyError(403, "INVALID_GRANT");
  }
  db.exec("SAVEPOINT risk_v2_complete");
  try {
    if (op.taskId === "sample_vote") {
      const option = VOTE_OPTIONS.find((value) => payloadHash(value) === op.payloadHash);
      if (!option) throw new StudyError(400, "INVALID_PAYLOAD");
      db.prepare(`INSERT INTO study_vote_commits_v1 (assessment_id, option_id, committed_at_ms)
        VALUES (?, ?, ?)`).run(op.assessmentId, option, now);
    }
    const result = db.prepare(`UPDATE study_progress_v2
      SET state = 'completed', completed_at_ms = ?, grant_hash = NULL
      WHERE assessment_id = ? AND state IN ('ready', 'passed')`)
      .run(now, op.assessmentId);
    if (result.changes !== 1) throw new StudyError(409, "INVALID_PROGRESS_STATE");
    db.exec("RELEASE risk_v2_complete");
  } catch (error) {
    db.exec("ROLLBACK TO risk_v2_complete");
    db.exec("RELEASE risk_v2_complete");
    throw error;
  }
}
