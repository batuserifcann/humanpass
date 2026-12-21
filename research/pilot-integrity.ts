import { hasKeys } from "@/lib/study/fields";
import { STUDY_SCHEMA_VERSION, STUDY_TASKS, STUDY_TASK_VERSION,
  type BrowserEvent, type BrowserEventBatch, type ServerObservation, type StudySession } from "@/lib/study/contracts";

// P07A: inspect an exported visit without reading participant codes or ground truth.
export type Visit = {
  session: StudySession;
  batches: readonly BrowserEventBatch[];
  observations: readonly ServerObservation[];
};

const ms = (n: number) => Number.isSafeInteger(n) && n >= 0;
const id = (s: unknown) => typeof s === "string" && s.length > 0;
function validEvent(event: BrowserEvent) {
  if (!event || !ms(event.seq) || !event.seq || !ms(event.elapsedMs)) return false;
  const only = (field: string) => hasKeys(event, ["seq", "elapsedMs", "type", field]);
  switch (event.type) {
    case "pointer": return only("distance") && Number.isFinite(event.distance) && event.distance >= 0;
    case "scroll": return only("delta") && Number.isFinite(event.delta);
    case "focus": return only("focused") && typeof event.focused === "boolean";
    case "visibility": return only("visible") && typeof event.visible === "boolean";
    case "click": return only("target") && ["search", "result", "submit", "option", "vote"].includes(event.target);
    case "key_interval": return only("intervalMs") && ms(event.intervalMs) && event.intervalMs <= event.elapsedMs;
    case "task_complete": return only("durationMs") && ms(event.durationMs) && event.durationMs <= event.elapsedMs;
    default: return false;
  }
}

export function validBatch(batch: unknown): batch is BrowserEventBatch {
  return hasKeys(batch, ["schemaVersion", "studySessionId", "operationId", "batchId", "events"])
    && batch.schemaVersion === STUDY_SCHEMA_VERSION && id(batch.studySessionId) && id(batch.operationId)
    && id(batch.batchId) && Array.isArray(batch.events) && batch.events.length > 0
    && batch.events.every(validEvent) && Buffer.byteLength(JSON.stringify(batch)) <= 64 * 1024;
}

function validObservation(row: ServerObservation) {
  const fields = ["schemaVersion", "studySessionId", "operationId", "serverSeq", "receivedAtMs", "outcome", "request"];
  if (!row || !["accepted", "duplicate", "failed"].includes(row.outcome)) return false;
  return row.request === "task_start" ? hasKeys(row, fields)
    : row.request === "event_batch" && hasKeys(row, [...fields, "batchId"]) && id(row.batchId);
}

export function inspectVisit({ session, batches, observations }: Visit) {
  const operations = session.operations.map(op => op.operationId);
  const validSession = hasKeys(session, ["schemaVersion", "taskVersion", "studySessionId", "operations"])
    && session.schemaVersion === STUDY_SCHEMA_VERSION && session.taskVersion === STUDY_TASK_VERSION
    && id(session.studySessionId) && operations.length <= STUDY_TASKS.length
    && new Set(operations).size === operations.length && operations.every(id)
    && session.operations.every((op, i) => hasKeys(op, ["taskId", "operationId"]) && op.taskId === STUDY_TASKS[i]);
  const belongs = (record: BrowserEventBatch | ServerObservation) =>
    record.studySessionId === session.studySessionId && operations.includes(record.operationId);
  const stored = new Map<string, BrowserEventBatch>();
  const accepted = new Set<string>();
  const started = new Set<string>();
  const complete = new Set<string>();
  const errors = new Set<string>();
  if (!validSession) errors.add("bad_session");
  let validBatches = 0, bytes = 0;
  for (const batch of batches) {
    if (!validBatch(batch)) {
      errors.add("bad_batch");
      continue;
    }
    validBatches++;
    if (!belongs(batch)) errors.add("wrong_session_or_operation");
    else if (stored.has(batch.batchId)) errors.add("duplicate_stored_batch");
    else {
      stored.set(batch.batchId, batch);
      bytes += Buffer.byteLength(JSON.stringify(batch));
    }
  }
  if (bytes > 1024 * 1024) errors.add("visit_too_large");
  const lastSample = { pointer: -Infinity, scroll: -Infinity };
  let next = 1, elapsed = 0, lastReceived = 0, retries = 0, failures = 0;
  // A duplicate receipt is expected on retry. Only the first accepted copy advances seq.
  for (const [index, row] of observations.entries()) {
    if (!validObservation(row)) {
      errors.add("bad_observation");
      continue;
    }
    if (!belongs(row)) {
      errors.add("wrong_session_or_operation");
      continue;
    }
    if (row.schemaVersion !== STUDY_SCHEMA_VERSION || row.serverSeq !== index + 1
      || !ms(row.receivedAtMs) || row.receivedAtMs < lastReceived) {
      errors.add("server_order");
      continue;
    }
    lastReceived = row.receivedAtMs;
    if (row.outcome === "failed") { failures++; continue; }
    if (row.outcome === "duplicate") {
      retries++;
      if (row.request === "event_batch" ? !accepted.has(row.batchId)
        || stored.get(row.batchId)?.operationId !== row.operationId : !started.has(row.operationId)) {
        errors.add("unknown_retry");
      }
      continue;
    }
    if (row.outcome !== "accepted") { errors.add("bad_outcome"); continue; }
    if (row.request === "task_start") {
      if (operations[started.size] !== row.operationId) errors.add("task_order");
      started.add(row.operationId);
      continue;
    }
    const batch = stored.get(row.batchId);
    if (!batch || batch.operationId !== row.operationId || !started.has(row.operationId)
      || accepted.has(row.batchId)) {
      errors.add("bad_receipt");
      continue;
    }
    accepted.add(row.batchId);
    for (const event of batch.events) {
      if (event.seq !== next++ || event.elapsedMs < elapsed) errors.add("browser_order");
      elapsed = event.elapsedMs;
      if (event.type === "pointer" || event.type === "scroll") {
        if (elapsed - lastSample[event.type] < 100) errors.add("sample_rate");
        lastSample[event.type] = elapsed;
      }
      if (event.type === "task_complete") {
        if (complete.has(row.operationId)) errors.add("duplicate_completion");
        complete.add(row.operationId);
      }
    }
  }
  if (started.size !== operations.length || started.size === 0) errors.add("missing_start");
  if (accepted.size !== stored.size) errors.add("unmatched_batch");
  return {
    batches: batches.length, validBatches, receivedBatches: accepted.size, retries, failures,
    expectedTasks: STUDY_TASKS.length, startedTasks: started.size, completedTasks: complete.size,
    ordered: errors.size === 0,
    errors: [...errors],
  };
}

// P08A: aggregate the assigned slice only. Withdrawn sessions must be removed upstream.
// Never count events as people or turn planned sample sizes into recorded results.
export function summarizeSlice(visits: readonly Visit[]) {
  const seen = new Set<string>();
  const rows = visits.map(visit => {
    const key = visit.session.studySessionId;
    if (!id(key) || seen.has(key)) throw new Error("INVALID_VISIT_MANIFEST");
    seen.add(key);
    return inspectVisit(visit);
  });
  const sum = (key: "batches" | "validBatches" | "completedTasks" | "expectedTasks" | "retries" | "failures") =>
    rows.reduce((n, row) => n + row[key], 0);
  const errorVisits: Record<string, number> = {};
  for (const row of rows) {
    for (const code of row.errors) errorVisits[code] = (errorVisits[code] ?? 0) + 1;
  }
  return {
    errorVisits, fullyCompletedVisits: rows.filter(row => row.ordered && row.completedTasks === row.expectedTasks).length,
    visits: rows.length, orderedVisits: rows.filter(row => row.ordered).length,
    batches: sum("batches"), validBatches: sum("validBatches"),
    completedTasks: sum("completedTasks"), expectedTasks: sum("expectedTasks"),
    retries: sum("retries"), failures: sum("failures"),
  };
}
