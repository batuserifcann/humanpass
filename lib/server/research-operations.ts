import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { assess } from "@/lib/risk/score";
import type { RiskAssessment, RiskPolicy } from "@/lib/risk/types";
import { STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION, STUDY_TASKS } from "@/lib/study/contracts";
import {
  bindingHash, digest, OPERATION_TTL_MS, payloadHash,
  type ActionRequest, type AssessmentRequest, type OperationBinding,
} from "@/lib/study/operation";
import { freezeMeasurements } from "./measurement-store";

export class StudyError extends Error {
  constructor(readonly status: number, code: string) { super(code); }
}

// Only P13/P14 tables. P04 owns sessions and the operation view, P15 owns grants.
export function prepareDecisions(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_decisions_v1 (
      study_session_id TEXT NOT NULL REFERENCES study_sessions(study_session_id) ON DELETE CASCADE,
      operation_id TEXT NOT NULL,
      assessment_id TEXT NOT NULL UNIQUE,
      task_id TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      binding_hash TEXT NOT NULL,
      expires_at_ms INTEGER NOT NULL,
      decision_json TEXT NOT NULL,
      decision_hash TEXT NOT NULL,
      PRIMARY KEY(study_session_id, operation_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS study_vote_commits_v1 (
      assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
      option_id TEXT NOT NULL CHECK(option_id IN ('a','b')),
      committed_at_ms INTEGER NOT NULL
    ) STRICT;
  `);
}

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function activeOperation(db: DatabaseSync, sessionHash: string, operationId: string, now: number) {
  const row = db.prepare(`
    SELECT s.study_session_id, s.expires_at_ms, o.task_id, o.evidence_json
    FROM study_sessions s JOIN study_operation_evidence_v1 o USING(study_session_id)
    WHERE s.session_hash = ? AND s.consent_active = 1 AND s.expires_at_ms > ?
      AND o.operation_id = ? AND o.schema_version = ? AND o.task_version = ?
    LIMIT 2
  `).all(sessionHash, now, operationId, STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION);
  if (row.length !== 1) throw new StudyError(403, "OPERATION_UNAVAILABLE");
  const { study_session_id: studySessionId, expires_at_ms: expiresAtMs, task_id, evidence_json } = row[0];
  const taskId = STUDY_TASKS.find((id) => id === task_id);
  if (!taskId || typeof studySessionId !== "string" || !studySessionId ||
      typeof expiresAtMs !== "number" || !Number.isSafeInteger(expiresAtMs)) {
    throw new StudyError(503, "STUDY_UNAVAILABLE");
  }
  return { studySessionId, taskId, expiresAtMs, evidence: evidence_json };
}

export function findDecision(db: DatabaseSync, session: string, operation: string) {
  return db.prepare(`
    SELECT d.*, v.committed_at_ms
    FROM study_decisions_v1 d LEFT JOIN study_vote_commits_v1 v USING(assessment_id)
    WHERE d.study_session_id = ? AND d.operation_id = ?
  `).get(session, operation);
}

function readEvidence(json: unknown): unknown {
  if (typeof json !== "string") return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

type StoredDecision = NonNullable<ReturnType<typeof findDecision>>;

export function readDecision(row: StoredDecision, op: OperationBinding, now: number): RiskAssessment {
  if (row.committed_at_ms !== null) throw new StudyError(409, "ALREADY_COMMITTED");
  if (!Number.isSafeInteger(op.expiresAtMs) || op.expiresAtMs <= now) {
    throw new StudyError(410, "ASSESSMENT_EXPIRED");
  }
  if (row.binding_hash !== bindingHash(op) || row.payload_hash !== op.payloadHash
    || row.task_id !== op.taskId || row.assessment_id !== op.assessmentId) {
    throw new StudyError(409, "OPERATION_MISMATCH");
  }
  if (typeof row.decision_json !== "string" || digest(row.decision_json) !== row.decision_hash) {
    throw new StudyError(503, "INVALID_DECISION");
  }
  const decision: RiskAssessment = JSON.parse(row.decision_json);
  if (decision.schemaVersion !== STUDY_SCHEMA_VERSION || decision.studySessionId !== op.studySessionId
    || decision.operationId !== op.operationId || decision.assessmentId !== op.assessmentId
    || !Number.isSafeInteger(decision.assessedAtMs) || decision.assessedAtMs > now
    || op.expiresAtMs - decision.assessedAtMs > OPERATION_TTL_MS
    || !["low_risk", "needs_verification", "insufficient_evidence"].includes(decision.state)
    || (decision.state === "insufficient_evidence" ? decision.automationScore !== null :
      !Number.isFinite(decision.automationScore) || decision.automationScore < 0 || decision.automationScore > 1)) {
    throw new StudyError(503, "INVALID_DECISION");
  }
  return decision;
}

export function assessOperation(db: DatabaseSync, sessionHash: string, request: AssessmentRequest,
  policy: RiskPolicy | null, loss = "missing") {
  return transaction(db, () => {
    const now = Date.now();
    const { operationId, optionId } = request;
    const active = activeOperation(db, sessionHash, operationId, now);
    const { studySessionId, taskId } = active;
    if ((taskId === "sample_vote") !== (optionId !== undefined)) {
      throw new StudyError(400, "INVALID_PAYLOAD");
    }
    const previous = findDecision(db, studySessionId, operationId);
    const binding: OperationBinding = {
      studySessionId, operationId, taskId, payloadHash: payloadHash(optionId),
      assessmentId: previous ? String(previous.assessment_id) : randomUUID(),
      expiresAtMs: previous ? Number(previous.expires_at_ms) : Math.min(now + OPERATION_TTL_MS, active.expiresAtMs),
    };
    const { assessmentId, expiresAtMs } = binding;
    // A retry never moves the evidence cutoff or extends the lifetime of the decision.
    if (previous) return { assessment: readDecision(previous, binding, now), expiresAtMs };
    const assessment = assess({ studySessionId, operationId, assessmentId, assessedAtMs: now },
      readEvidence(active.evidence), policy);
    const json = JSON.stringify(assessment);
    db.prepare(`INSERT INTO study_decisions_v1
      (study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash,
       expires_at_ms, decision_json, decision_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(studySessionId, operationId, assessmentId, taskId,
      binding.payloadHash, bindingHash(binding), expiresAtMs, json, digest(json));
    freezeMeasurements(db, studySessionId, operationId, assessmentId, now, loss);
    return { assessment, expiresAtMs };
  });
}

export function commitVote(db: DatabaseSync, sessionHash: string, request: ActionRequest) {
  return transaction(db, () => {
    const now = Date.now();
    const { operationId, assessmentId, optionId, grant } = request;
    const { studySessionId, taskId } = activeOperation(db, sessionHash, operationId, now);
    if (taskId !== "sample_vote") throw new StudyError(403, "NOT_A_VOTE");
    const row = findDecision(db, studySessionId, operationId);
    if (!row) throw new StudyError(409, "ASSESSMENT_REQUIRED");
    const binding = { studySessionId, operationId, taskId, assessmentId,
      payloadHash: payloadHash(optionId), expiresAtMs: Number(row.expires_at_ms) };
    const decision = readDecision(row, binding, now);
    if (decision.state !== "low_risk") {
      if (!grant) throw new StudyError(403, "STEP_UP_REQUIRED");
      // A non-STRICT SQLite column can store text, which sorts above numeric timestamps.
      const result = db.prepare(`UPDATE study_grants SET consumed_at_ms = ?
        WHERE grant_hash = ? AND binding_hash = ? AND consumed_at_ms IS NULL
          AND typeof(expires_at_ms) = 'integer' AND expires_at_ms > ? AND expires_at_ms <= ?`)
        .run(now, digest(grant), bindingHash(binding), now, Number.MAX_SAFE_INTEGER);
      if (result.changes !== 1) throw new StudyError(403, "INVALID_GRANT");
    }
    db.prepare(`INSERT INTO study_vote_commits_v1 (assessment_id, option_id, committed_at_ms)
      VALUES (?, ?, ?)`).run(assessmentId, optionId, now);
    return { operationId, assessmentId, committedAtMs: now };
  });
}
