import type {
  BrowserEventBatch,
  ServerObservation,
  StudyAssessment,
  StudyProvenance,
  StudySession,
} from "@/lib/study/contracts";

// Hand-authored protocol examples, never a measured run or a training sample.
const visit = { schemaVersion: 1, studySessionId: "session-001" } as const;
const search = { ...visit, operationId: "op-001" };
const form = { ...visit, operationId: "op-002" };
const vote = { ...visit, operationId: "op-003" };

export const session = {
  ...visit,
  taskVersion: 1,
  operations: [
    { operationId: search.operationId, taskId: "catalog_search" },
    { operationId: form.operationId, taskId: "synthetic_form" },
    { operationId: vote.operationId, taskId: "sample_vote" },
  ],
} as const satisfies StudySession;

export const provenance = {
  ...visit,
  origin: "scripted_bot",
  controllerGroupId: "synthetic-family-01",
  evidenceRef: "synthetic-manifest-01",
} as const satisfies StudyProvenance;

export const batches = [
  {
    ...search,
    batchId: "batch-1",
    events: [
      { seq: 1, elapsedMs: 200, type: "focus", focused: true },
      { seq: 2, elapsedMs: 820, type: "pointer", distance: 0.32 },
      { seq: 3, elapsedMs: 1230, type: "click", target: "result" },
      { seq: 4, elapsedMs: 1230, type: "task_complete", durationMs: 1230 },
    ],
  },
  {
    ...form,
    batchId: "batch-2",
    events: [
      { seq: 5, elapsedMs: 1810, type: "visibility", visible: true },
      { seq: 6, elapsedMs: 2060, type: "scroll", delta: 0.45 },
      { seq: 7, elapsedMs: 2310, type: "key_interval", intervalMs: 45 },
      { seq: 8, elapsedMs: 2550, type: "click", target: "submit" },
      { seq: 9, elapsedMs: 2550, type: "task_complete", durationMs: 750 },
    ],
  },
  {
    ...vote,
    batchId: "batch-3",
    events: [
      { seq: 10, elapsedMs: 3250, type: "click", target: "option" },
      { seq: 11, elapsedMs: 3500, type: "task_complete", durationMs: 500 },
    ],
  },
] as const satisfies readonly BrowserEventBatch[];

const epoch = 1_700_000_000_000;
const start = { request: "task_start", outcome: "accepted" } as const;
const receipt = { request: "event_batch", outcome: "accepted" } as const;
export const observations = [
  { ...search, ...start, serverSeq: 1, receivedAtMs: epoch },
  { ...search, ...receipt, serverSeq: 2, receivedAtMs: epoch + 1300, batchId: "batch-1" },
  { ...form, ...start, serverSeq: 3, receivedAtMs: epoch + 1800 },
  { ...form, ...receipt, serverSeq: 4, receivedAtMs: epoch + 2600, batchId: "batch-2" },
  { ...vote, ...start, serverSeq: 5, receivedAtMs: epoch + 3000 },
  // Browser events 10–11 arrive after the vote assessment.
  { ...vote, ...receipt, serverSeq: 6, receivedAtMs: epoch + 3900, batchId: "batch-3" },
] as const satisfies readonly ServerObservation[];

const versions = { featureVersion: "synthetic-features-v1", modelVersion: "synthetic-model-v1" };
export const assessments = [
  {
    ...search,
    ...versions,
    assessmentId: "assessment-1",
    assessedAtMs: epoch + 1400,
    evidenceWindow: { browserSeq: { first: 1, last: 4 }, serverSeq: { first: 1, last: 2 } },
    usedSignals: ["pointer", "click", "task_complete", "server_requests"],
    missingSignals: [],
    state: "low_risk",
    reasonCodes: ["low_score"],
    automationScore: 0.12,
  },
  {
    ...form,
    ...versions,
    assessmentId: "assessment-2",
    assessedAtMs: epoch + 2700,
    evidenceWindow: { browserSeq: { first: 5, last: 9 }, serverSeq: { first: 3, last: 4 } },
    usedSignals: ["scroll", "key_interval", "task_complete", "server_requests"],
    missingSignals: [],
    state: "needs_verification",
    reasonCodes: ["elevated_score"],
    automationScore: 0.78,
  },
  {
    ...vote,
    assessmentId: "assessment-3",
    assessedAtMs: epoch + 3600,
    evidenceWindow: { browserSeq: null, serverSeq: { first: 5, last: 5 } },
    usedSignals: ["server_requests"],
    missingSignals: ["click", "task_complete"],
    state: "insufficient_evidence",
    reasonCodes: ["missing_browser_evidence"],
    automationScore: null,
    featureVersion: null,
    modelVersion: null,
  },
] as const satisfies readonly StudyAssessment[];
