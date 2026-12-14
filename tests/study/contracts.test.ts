import { describe, expect, expectTypeOf, it } from "vitest";
import {
  STUDY_SCHEMA_VERSION,
  STUDY_TASK_VERSION,
  STUDY_TASKS,
  type BrowserEvent,
  type BrowserEventBatch,
  type ServerObservation,
  type StudyAssessment,
  type StudySignal,
} from "@/lib/study/contracts";
import { assessments, batches, observations, provenance, session } from "../fixtures/study.synthetic";

// Fixture checks only. No scoring or request validation runs in the application.
const events = batches.flatMap<BrowserEvent>((batch) => batch.events);
const isMs = (n: number) => Number.isSafeInteger(n) && n >= 0;
const eventFields = {
  pointer: "distance", scroll: "delta", focus: "focused", visibility: "visible",
  click: "target", key_interval: "intervalMs", task_complete: "durationMs",
} satisfies Record<BrowserEvent["type"], string>;

function hasOnlyFields(value: object, fields: string[]) {
  return Object.keys(value).every((key) => fields.includes(key));
}

function hasOnlyBrowserFields(batch: BrowserEventBatch) {
  return hasOnlyFields(batch, ["schemaVersion", "studySessionId", "operationId", "batchId", "events"])
    && batch.events.every((event) =>
      hasOnlyFields(event, ["seq", "elapsedMs", "type", eventFields[event.type]]));
}

function inVisitOrder(items: readonly BrowserEvent[]) {
  return items.every((event, index) =>
    event.seq === index + 1 && isMs(event.elapsedMs)
    && (index === 0 || items[index - 1].elapsedMs <= event.elapsedMs));
}

function matchesReceipt(batch: BrowserEventBatch, record: ServerObservation) {
  return record.request === "event_batch" && record.outcome === "accepted"
    && record.studySessionId === batch.studySessionId && record.operationId === batch.operationId
    && record.batchId === batch.batchId;
}

function inWindow(record: ServerObservation, decision: StudyAssessment) {
  const window = decision.evidenceWindow.serverSeq;
  return window !== null && record.studySessionId === decision.studySessionId
    && record.operationId === decision.operationId && record.receivedAtMs <= decision.assessedAtMs
    && record.serverSeq >= window.first && record.serverSeq <= window.last;
}

function range(numbers: number[]) {
  return numbers.length ? { first: numbers[0], last: numbers.at(-1) } : null;
}

describe("study v1 · session-001", () => {
  it("links exactly three tasks and decisions to one visit, with a separate manifest", () => {
    expect(session.taskVersion).toBe(STUDY_TASK_VERSION);
    expect(session.operations.map((op) => op.taskId)).toEqual(STUDY_TASKS);
    const ids = session.operations.map((op) => op.operationId);
    expect(new Set(ids).size).toBe(3);
    expect(assessments.map((item) => item.operationId)).toEqual(ids);
    expect(new Set(assessments.map((item) => item.assessmentId)).size).toBe(3);
    expect(new Set(batches.map((item) => item.batchId)).size).toBe(batches.length);
    for (const item of [session, provenance, ...batches, ...observations, ...assessments]) {
      expect(item.schemaVersion).toBe(STUDY_SCHEMA_VERSION);
      expect(item.studySessionId).toBe(session.studySessionId);
      if ("operationId" in item) expect(ids).toContain(item.operationId);
      if (item !== provenance) {
        for (const field of ["origin", "participantCode", "controllerGroupId", "evidenceRef"]) {
          expect(item).not.toHaveProperty(field);
        }
      }
    }
  });

  it("keeps the browser allowlist closed even when an object is spread into a fixture", () => {
    expect(batches.every(hasOnlyBrowserFields)).toBe(true);
    expect(new Set(events.map((event) => event.type))).toEqual(new Set(Object.keys(eventFields)));
    const batch = batches[0];
    for (const field of ["origin", "participantCode", "controllerGroupId", "receivedAtMs", "ip"]) {
      expect(hasOnlyBrowserFields({ ...batch, [field]: "forbidden" })).toBe(false);
    }
    for (const field of ["key", "text", "password", "url", "origin", "wallet", "userAgent"]) {
      const event = { ...batches[1].events[2], [field]: "forbidden" };
      expect(hasOnlyBrowserFields({ ...batch, events: [event] })).toBe(false);
    }
  });

  it("keeps session-wide sequence across tasks, allowing equal elapsed times", () => {
    expect(inVisitOrder(events)).toBe(true);
    const [first, second, third] = events;
    expect(inVisitOrder([first, first])).toBe(false);
    expect(inVisitOrder([first, third])).toBe(false);
    expect(inVisitOrder([first, second, first])).toBe(false);
    expect(inVisitOrder([first, { ...second, elapsedMs: first.elapsedMs - 1 }])).toBe(false);
    for (const event of events) {
      if (event.type === "key_interval") expect(isMs(event.intervalMs)).toBe(true);
      if (event.type === "task_complete") expect(isMs(event.durationMs)).toBe(true);
      if (event.type === "pointer") {
        expect(Number.isFinite(event.distance)).toBe(true);
        expect(event.distance).toBeGreaterThanOrEqual(0);
      }
      if (event.type === "scroll") expect(Number.isFinite(event.delta)).toBe(true);
    }
    observations.forEach((record, index) => {
      expect(record.serverSeq).toBe(index + 1);
      expect(isMs(record.receivedAtMs)).toBe(true);
    });
  });

  it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])("rejects invalid ms %s", (elapsedMs) => {
    expect(inVisitOrder([{ ...events[0], elapsedMs }])).toBe(false);
  });

  it("matches a batch only to its own accepted receipt", () => {
    for (const batch of batches) {
      expect(observations.filter((record) => matchesReceipt(batch, record))).toHaveLength(1);
    }
    const receipt = observations[1];
    for (const patch of [
      { studySessionId: "other" }, { operationId: "op-002" }, { batchId: "other" },
      { outcome: "duplicate" }, { outcome: "failed" },
    ] as const) {
      expect(matchesReceipt(batches[0], { ...receipt, ...patch })).toBe(false);
    }
  });

  it("respects the sequence cutoff even when receipts share the decision millisecond", () => {
    const vote = assessments[2];
    const receivedAtMs = vote.assessedAtMs;
    expect(inWindow({ ...observations[4], receivedAtMs }, vote)).toBe(true);
    expect(inWindow({ ...observations[5], receivedAtMs }, vote)).toBe(false);
    expect(inWindow({ ...observations[4], receivedAtMs: receivedAtMs + 1 }, vote)).toBe(false);
  });

  it.each<StudyAssessment>([...assessments])("reconstructs the frozen window for $operationId", (item) => {
    expect(isMs(item.assessedAtMs)).toBe(true);
    const records = observations.filter((record) => inWindow(record, item));
    const available = batches
      .filter((batch) => records.some((record) => matchesReceipt(batch, record)))
      .flatMap<BrowserEvent>((batch) => batch.events);
    expect(item.evidenceWindow).toEqual({
      serverSeq: range(records.map((record) => record.serverSeq)),
      browserSeq: range(available.map((event) => event.seq)),
    });
    const signals = new Set<StudySignal>(available.map((event) => event.type));
    if (records.length) signals.add("server_requests");
    for (const signal of item.usedSignals) expect(signals.has(signal)).toBe(true);
    for (const signal of item.missingSignals) expect(signals.has(signal)).toBe(false);
    expect(item.reasonCodes.length).toBeGreaterThan(0);
    if (item.state === "insufficient_evidence") {
      expectTypeOf(item.automationScore).toEqualTypeOf<null>();
      expect(item.automationScore).toBeNull();
    } else {
      expectTypeOf(item.automationScore).toEqualTypeOf<number>();
      expect(item.automationScore).toBeGreaterThanOrEqual(0);
      expect(item.automationScore).toBeLessThanOrEqual(1);
      expect(item.featureVersion).toBeTruthy();
      expect(item.modelVersion).toBeTruthy();
    }
  });

  it("preserves the protocol walkthrough without turning known origin or late events into a score", () => {
    expect(provenance.origin).toBe("scripted_bot");
    expect(assessments.map((a) => [a.operationId, a.state, a.reasonCodes, a.automationScore])).toEqual([
      ["op-001", "low_risk", ["low_score"], 0.12],
      ["op-002", "needs_verification", ["elevated_score"], 0.78],
      ["op-003", "insufficient_evidence", ["missing_browser_evidence"], null],
    ]);
    const vote = assessments[2];
    expect(batches[2].events.map((event) => event.seq)).toEqual([10, 11]);
    expect(observations[5].receivedAtMs).toBeGreaterThan(vote.assessedAtMs);
    expect(vote.evidenceWindow).toEqual({ browserSeq: null, serverSeq: { first: 5, last: 5 } });
    expect(vote.missingSignals).toEqual(["click", "task_complete"]);
  });
});
