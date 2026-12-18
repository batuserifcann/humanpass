import { STUDY_SCHEMA_VERSION, type EvidenceWindow, type StudyAssessment, type StudySignal } from "@/lib/study/contracts";
import { hasKeys } from "@/lib/study/fields";
import { infer } from "./model";
import {
  FEATURE_NAMES, FEATURE_VERSION, type AssessmentContext, type Evidence,
  type RiskAssessment, type RiskPolicy,
} from "./types";

const integer = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
function validRange(range: unknown) {
  return range === null || (hasKeys(range, ["first", "last"]) && integer(range.first)
    && range.first > 0 && integer(range.last) && range.last >= range.first);
}

export function isEvidence(value: unknown): value is Evidence {
  if (!hasKeys(value, ["featureVersion", "evidenceWindow", "lastReceivedAtMs", "integrity", "features"])
    || value.featureVersion !== FEATURE_VERSION || value.integrity !== "ok"
    || !hasKeys(value.features, FEATURE_NAMES) || !Object.values(value.features).every(n => n === null || integer(n))
    || !hasKeys(value.evidenceWindow, ["browserSeq", "serverSeq"])) return false;
  const { browserSeq, serverSeq } = value.evidenceWindow;
  return validRange(browserSeq) && validRange(serverSeq)
    && (serverSeq === null ? value.lastReceivedAtMs === null : integer(value.lastReceivedAtMs));
}

type MissingReason = Extract<StudyAssessment, { state: "insufficient_evidence" }>["reasonCodes"][number];

// Explicit exploratory baseline. The thresholds are supplied by the study, not learned here.
function rules(durationMs: number, requests: number, duplicates: number, failures: number) {
  const speed = Math.max(0, 1 - durationMs / 1000);
  return 0.6 * speed + 0.4 * ((duplicates + failures) / requests);
}

export function assess(context: AssessmentContext, input: unknown, policy: RiskPolicy | null): RiskAssessment {
  const base = {
    schemaVersion: STUDY_SCHEMA_VERSION,
    studySessionId: context.studySessionId, operationId: context.operationId,
    assessmentId: context.assessmentId, assessedAtMs: context.assessedAtMs,
    policyVersion: policy?.version ?? null,
  };
  let evidenceWindow: EvidenceWindow = { browserSeq: null, serverSeq: null };
  const usedSignals: StudySignal[] = [];
  const missingSignals: StudySignal[] = [];
  const insufficient = (reason: MissingReason): RiskAssessment => ({
    ...base, evidenceWindow, usedSignals, missingSignals, state: "insufficient_evidence",
    automationScore: null, modelVersion: null, featureVersion: evidenceWindow.serverSeq ? FEATURE_VERSION : null,
    reasonCodes: [reason],
  });
  if (!integer(context.assessedAtMs) || !isEvidence(input)
    || (input.lastReceivedAtMs !== null && input.lastReceivedAtMs > context.assessedAtMs)) {
    return insufficient("invalid_evidence");
  }
  const { durationMs, requestCount, duplicateCount, failedCount } = input.features;
  const { browserSeq, serverSeq } = input.evidenceWindow;
  if ((!browserSeq && durationMs !== null) || (browserSeq && !serverSeq)
    || (!serverSeq && [requestCount, duplicateCount, failedCount].some(n => n !== null))
    || (serverSeq && requestCount !== null && requestCount > serverSeq.last - serverSeq.first + 1)
    || (requestCount !== null && (duplicateCount ?? 0) + (failedCount ?? 0) > requestCount)) {
    return insufficient("invalid_evidence");
  }
  evidenceWindow = input.evidenceWindow;
  const browserMissing = !browserSeq || durationMs === null;
  const serverMissing = !serverSeq || requestCount === null || duplicateCount === null || failedCount === null;
  (browserMissing ? missingSignals : usedSignals).push("task_complete");
  (serverMissing ? missingSignals : usedSignals).push("server_requests");
  if (serverMissing) return insufficient("missing_server_evidence");
  if (browserMissing) return insufficient("missing_browser_evidence");
  if (browserSeq.first === browserSeq.last || requestCount - duplicateCount - failedCount < 2) {
    return insufficient("too_few_signals");
  }
  if (!policy) return insufficient("model_unavailable");
  const values = [durationMs, requestCount, duplicateCount, failedCount] as const;
  const score = policy.mode === "rules-v1" ? rules(...values) : infer(policy.model, values);
  if (score === null || !Number.isFinite(score) || score < 0 || score > 1) return insufficient("model_unavailable");
  const scored = {
    ...base, evidenceWindow, usedSignals, missingSignals, automationScore: score,
    featureVersion: FEATURE_VERSION, modelVersion: policy.mode === "rules-v1" ? policy.mode : policy.model.version,
  };
  if (score < policy.lowBelow) return { ...scored, state: "low_risk", reasonCodes: ["low_score"] };
  return { ...scored, state: "needs_verification",
    reasonCodes: [score >= policy.verifyAt ? "elevated_score" : "ambiguous_score"] };
}
