import { createHash } from "node:crypto";
import type { StudyTaskId } from "./contracts";

export const OPERATION_TTL_MS = 120_000;
export const STUDY_COOKIE = "hp_study";
export const VOTE_OPTIONS = ["a", "b"] as const;
export type VoteOption = (typeof VOTE_OPTIONS)[number];
export type AssessmentRequest = { operationId: string; optionId?: VoteOption };
export type ActionRequest = {
  operationId: string;
  assessmentId: string;
  optionId: VoteOption;
  grant?: string;
};

export type OperationBinding = {
  studySessionId: string;
  operationId: string;
  assessmentId: string;
  taskId: StudyTaskId;
  payloadHash: string;
  expiresAtMs: number;
};

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function payloadHash(option?: VoteOption) {
  return digest(JSON.stringify(["study-payload-v1", option ?? null]));
}

// Shared with the step-up issuer. Rebuild from the persisted decision, never from client metadata.
export function bindingHash(binding: OperationBinding) {
  const { studySessionId, operationId, assessmentId, taskId, payloadHash, expiresAtMs } = binding;
  return digest(JSON.stringify([
    "study-operation-v1", studySessionId, operationId, assessmentId, taskId, payloadHash, expiresAtMs,
  ]));
}
