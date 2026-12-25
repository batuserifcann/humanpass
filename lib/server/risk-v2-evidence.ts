import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { buildEvidence, type FrozenEvidence } from "@/lib/risk/v2/evidence";
import { STUDY_SCHEMA_VERSION, STUDY_TASKS } from "@/lib/study/contracts";
import { bindingHash, digest } from "@/lib/study/operation";
import { validMeasurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function readFrozenEvidence(
  db: DatabaseSync,
  studySessionId: string,
  operationId: string,
  assessmentId: string,
): FrozenEvidence | null {
  const rawRow: unknown = db
    .prepare(
      `SELECT d.study_session_id, d.operation_id, d.assessment_id, d.task_id,
              d.payload_hash, d.binding_hash, d.expires_at_ms, d.decision_json, d.decision_hash,
              c.seq AS cutoff_seq, c.loss AS cutoff_loss
       FROM study_decisions_v1 d
       JOIN study_measurement_cutoffs_v2 c ON c.assessment_id = d.assessment_id
       WHERE d.study_session_id = ? AND d.operation_id = ? AND d.assessment_id = ?`,
    )
    .get(studySessionId, operationId, assessmentId);
  if (typeof rawRow !== "object" || rawRow === null) return null;
  const row = rawRow as Record<string, unknown>;

  const taskId = STUDY_TASKS.find((id) => id === row.task_id);
  const payloadHash = row.payload_hash;
  const storedBindingHash = row.binding_hash;
  const expiresAtMs = row.expires_at_ms;
  const decisionJson = row.decision_json;
  const decisionHash = row.decision_hash;
  const seq = row.cutoff_seq;
  const loss = row.cutoff_loss;

  if (
    row.study_session_id !== studySessionId ||
    row.operation_id !== operationId ||
    row.assessment_id !== assessmentId ||
    taskId === undefined ||
    typeof payloadHash !== "string" ||
    typeof storedBindingHash !== "string" ||
    typeof expiresAtMs !== "number" ||
    !Number.isSafeInteger(expiresAtMs) ||
    typeof decisionJson !== "string" ||
    typeof decisionHash !== "string" ||
    typeof seq !== "number" ||
    !Number.isSafeInteger(seq) ||
    seq < 0 ||
    (loss !== null && typeof loss !== "string")
  ) {
    return null;
  }

  if (digest(decisionJson) !== decisionHash) return null;
  const binding = {
    studySessionId,
    operationId,
    taskId,
    payloadHash,
    assessmentId,
    expiresAtMs,
  };
  if (bindingHash(binding) !== storedBindingHash) return null;

  const rawDecision = parseJson(decisionJson);
  if (typeof rawDecision !== "object" || rawDecision === null || Array.isArray(rawDecision)) {
    return null;
  }
  const decision = rawDecision as Record<string, unknown>;
  const assessedAtMs = decision.assessedAtMs;
  const state = decision.state;
  const automationScore = decision.automationScore;
  const validState =
    state === "low_risk" || state === "needs_verification" || state === "insufficient_evidence";
  const validScore =
    state === "insufficient_evidence"
      ? automationScore === null
      : typeof automationScore === "number" &&
        Number.isFinite(automationScore) &&
        automationScore >= 0 &&
        automationScore <= 1;
  if (
    decision.schemaVersion !== STUDY_SCHEMA_VERSION ||
    decision.studySessionId !== studySessionId ||
    decision.operationId !== operationId ||
    decision.assessmentId !== assessmentId ||
    typeof assessedAtMs !== "number" ||
    !Number.isSafeInteger(assessedAtMs) ||
    assessedAtMs < 0 ||
    !validState ||
    !validScore
  ) {
    return null;
  }

  let payload: unknown = null;
  if (seq === 0) {
    if (typeof loss !== "string") return null;
  } else {
    if (loss !== null) return null;
    const rawPacket: unknown = db
      .prepare(
        `SELECT study_session_id, operation_id, seq, received_at_ms, payload, summary
         FROM study_measurements_v2
         WHERE study_session_id = ? AND operation_id = ? AND seq = ? AND received_at_ms <= ?`,
      )
      .get(studySessionId, operationId, seq, assessedAtMs);
    if (typeof rawPacket !== "object" || rawPacket === null) return null;
    const packet = rawPacket as Record<string, unknown>;
    const receivedAtMs = packet.received_at_ms;
    const packetPayload = packet.payload;
    const packetSummary = packet.summary;
    if (
      packet.study_session_id !== studySessionId ||
      packet.operation_id !== operationId ||
      packet.seq !== seq ||
      typeof receivedAtMs !== "number" ||
      !Number.isSafeInteger(receivedAtMs) ||
      receivedAtMs < 0 ||
      receivedAtMs > assessedAtMs ||
      typeof packetPayload !== "string" ||
      typeof packetSummary !== "string"
    ) {
      return null;
    }

    const measurement = parseJson(packetPayload);
    if (!validMeasurement(measurement) || measurement.operationId !== operationId) {
      return null;
    }
    if (!isDeepStrictEqual(parseJson(packetSummary), summarize(measurement))) {
      return null;
    }
    payload = measurement;
  }

  return buildEvidence(
    {
      studySessionId,
      operationId,
      assessmentId,
      taskId,
      assessedAtMs,
      seq,
      loss,
      featureVersion: "behavior-v2",
    },
    payload,
  );
}
