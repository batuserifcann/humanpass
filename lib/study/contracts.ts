/** Study protocol v1. All durations and timestamps use integer milliseconds. */
export const STUDY_SCHEMA_VERSION = 1 as const;
export const STUDY_TASK_VERSION = 1 as const;
export const STUDY_TASKS = ["catalog_search", "synthetic_form", "sample_vote"] as const;

type NonEmpty<T> = readonly [T, ...T[]];
type SessionRecord = {
  schemaVersion: typeof STUDY_SCHEMA_VERSION;
  studySessionId: string;
};
type OperationRecord = SessionRecord & { operationId: string };

export type StudyTaskId = (typeof STUDY_TASKS)[number];
export type StudyOperation = { operationId: string; taskId: StudyTaskId };
export type StudySession = SessionRecord & {
  taskVersion: typeof STUDY_TASK_VERSION;
  operations: readonly StudyOperation[];
};

/** seq and the monotonic time origin span the whole visit, including batch boundaries. */
export type BrowserEvent = {
  seq: number;
  elapsedMs: number;
} & (
  | { type: "pointer"; distance: number }
  | { type: "scroll"; delta: number }
  | { type: "focus"; focused: boolean }
  | { type: "visibility"; visible: boolean }
  | { type: "click"; target: "search" | "result" | "submit" | "option" | "vote" }
  | { type: "key_interval"; intervalMs: number }
  | { type: "task_complete"; durationMs: number }
);

export type BrowserEventBatch = OperationRecord & {
  batchId: string;
  events: NonEmpty<BrowserEvent>;
};

/** Server-owned receipt time is Unix ms. Only an accepted batch contributes events. */
export type ServerObservation = OperationRecord & {
  serverSeq: number;
  receivedAtMs: number;
  outcome: "accepted" | "duplicate" | "failed";
} & (
  | { request: "task_start" }
  | { request: "event_batch"; batchId: string }
);

/** Separate research manifest for grouping and labels. Never browser data or features. */
export type StudyProvenance = SessionRecord & (
  | { origin: "human"; participantCode: string; evidenceRef: string }
  | { origin: "scripted_bot" | "ai_agent"; controllerGroupId: string; evidenceRef: string }
  | { origin: "unknown"; reason: "unverified" | "mixed_control" }
);
export type ActorOrigin = StudyProvenance["origin"];

/** Inclusive, frozen at assessment. Null means no observations from that source. */
type SequenceRange = { first: number; last: number };
export type EvidenceWindow = {
  browserSeq: SequenceRange | null;
  serverSeq: SequenceRange | null;
};
export type StudySignal = BrowserEvent["type"] | "server_requests";

type Scored = {
  automationScore: number;
  featureVersion: string;
  modelVersion: string;
};

export type StudyAssessment = OperationRecord & {
  assessmentId: string;
  assessedAtMs: number;
  evidenceWindow: EvidenceWindow;
  usedSignals: readonly StudySignal[];
  missingSignals: readonly StudySignal[];
} & (
  | (Scored & { state: "low_risk"; reasonCodes: NonEmpty<"low_score"> })
  | (Scored & {
      state: "needs_verification";
      reasonCodes: NonEmpty<"elevated_score" | "ambiguous_score">;
    })
  | {
      state: "insufficient_evidence";
      automationScore: null;
      featureVersion: string | null;
      modelVersion: string | null;
      reasonCodes: NonEmpty<
        | "missing_browser_evidence"
        | "missing_server_evidence"
        | "too_few_signals"
        | "invalid_evidence"
        | "model_unavailable"
      >;
    }
);
export type AssessmentState = StudyAssessment["state"];
export type ReasonCode = StudyAssessment["reasonCodes"][number];
