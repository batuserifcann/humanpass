import { describe, expect, it } from "vitest";
import { buildEvidence, parseBoundary } from "@/lib/risk/v2/evidence";
import { STUDY_TASKS } from "@/lib/study/contracts";
import {
  validMeasurement,
  type Mark,
  type Measurement,
  type Method,
} from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("expected non-null");
  return v;
}

const baseRaw = () => ({
  studySessionId: "sess_1",
  operationId: "op-1",
  assessmentId: "assess-1",
  taskId: STUDY_TASKS[0],
  assessedAtMs: 1_700_000_000_000,
  seq: 1,
  loss: null,
  featureVersion: "behavior-v2",
});

const mk = (at: number, kind: Mark["kind"], method: Method = "mouse"): Mark => ({
  at,
  kind,
  method,
});

function bucket(at: number, moves: number, scrolls: number) {
  return {
    at,
    ms: 100,
    path: moves * 2,
    moves,
    turns: 0,
    scroll: 0,
    travel: scrolls * 3,
    scrolls,
    drag: 0,
  };
}

function measurement(
  marks: Mark[],
  buckets: Measurement["buckets"] = [],
  durationMs = 1000,
  operationId = "op-1"
): Measurement {
  return { version: 2, operationId, durationMs, buckets, marks };
}

function richMeasurement(): Measurement {
  return measurement(
    [
      mk(100, "blur", "keyboard"),
      mk(200, "hidden", "unknown"),
      mk(300, "press", "touch"),
      mk(350, "release", "touch"),
      mk(351, "activate", "unknown"),
      mk(400, "focus", "keyboard"),
      mk(500, "key", "keyboard"),
      mk(560, "key", "keyboard"),
      mk(600, "visible", "unknown"),
      mk(700, "activate", "unknown"),
      mk(750, "repeat", "keyboard"),
      mk(800, "bulk", "unknown"),
    ],
    [bucket(0, 2, 0), bucket(100, 0, 1), bucket(200, 3, 2), bucket(300, 0, 0)]
  );
}

describe("parseBoundary", () => {
  it("accepts exact valid boundaries for positive and seq0", () => {
    const positive = baseRaw();
    expect(parseBoundary(positive)).toEqual(positive);
    for (const loss of ["missing", "oversize", "timeout", "network", "visit_limit", "rejected"]) {
      const b = parseBoundary({ ...positive, seq: 0, loss });
      expect(b).not.toBeNull();
      expect(b?.loss).toBe(loss);
    }
  });

  it("rejects unknown version, malformed fields and extra sensitive keys", () => {
    const base = baseRaw();
    expect(parseBoundary({ ...base, featureVersion: "behavior-v1" })).toBeNull();
    expect(parseBoundary({ ...base, featureVersion: "v2" })).toBeNull();
    for (const key of ["bot", "option", "outcomes", "seed", "label"]) {
      expect(parseBoundary({ ...base, [key]: { nested: 1 } })).toBeNull();
    }
    expect(
      parseBoundary({
        studySessionId: "s",
        operationId: "o",
        assessmentId: "a",
        taskId: STUDY_TASKS[0],
        assessedAtMs: 1,
        loss: null,
        featureVersion: "behavior-v2",
      })
    ).toBeNull();
    expect(parseBoundary(null)).toBeNull();
    expect(parseBoundary([])).toBeNull();
    expect(parseBoundary("boundary")).toBeNull();
    expect(parseBoundary({ ...base, studySessionId: "" })).toBeNull();
    expect(parseBoundary({ ...base, operationId: "op 1" })).toBeNull();
    expect(parseBoundary({ ...base, assessmentId: "a".repeat(129) })).toBeNull();
    expect(parseBoundary({ ...base, taskId: "not_a_study_task" })).toBeNull();
    expect(parseBoundary({ ...base, assessedAtMs: -1 })).toBeNull();
    expect(parseBoundary({ ...base, assessedAtMs: 1.5 })).toBeNull();
    expect(parseBoundary({ ...base, assessedAtMs: Number.MAX_SAFE_INTEGER + 1 })).toBeNull();
  });

  it("enforces seq and loss pairing", () => {
    const base = baseRaw();
    expect(parseBoundary({ ...base, seq: 0, loss: null })).toBeNull();
    expect(parseBoundary({ ...base, seq: 0, loss: "bad" })).toBeNull();
    expect(parseBoundary({ ...base, seq: -1, loss: "network" })).toBeNull();
    expect(parseBoundary({ ...base, seq: 1.2 })).toBeNull();
    expect(parseBoundary({ ...base, seq: 2, loss: "network" })).toBeNull();
    expect(parseBoundary({ ...base, seq: 2, loss: "missing" })).toBeNull();
  });
});

describe("buildEvidence", () => {
  it("returns missing state only for seq0 with null payload", () => {
    const raw0 = { ...baseRaw(), seq: 0, loss: "missing" };
    const ev = must(buildEvidence(raw0, null));
    expect(ev.boundary).toEqual(parseBoundary(raw0));
    expect(ev.metrics).toBeNull();
    expect(ev.methods).toEqual([]);
    expect(ev.keyIntervals).toBe(0);
    expect(ev.activeMoveBuckets).toBe(0);
    expect(ev.activeScrollBuckets).toBe(0);
    expect(ev.visibleMs).toBe(0);
    expect(ev.independentActions).toBe(0);
    expect(ev.transitionCount).toBe(0);
    expect(Object.isFrozen(ev)).toBe(true);
    expect(Object.isFrozen(ev.methods)).toBe(true);

    expect(buildEvidence(raw0, measurement([]))).toBeNull();
    expect(buildEvidence(baseRaw(), null)).toBeNull();
    expect(buildEvidence({ ...raw0, loss: null }, null)).toBeNull();
    expect(buildEvidence({ ...raw0, bot: true }, null)).toBeNull();
  });

  it("handles zero measurement and enforces operation correspondence", () => {
    const zero = measurement([]);
    zero.durationMs = 0;
    expect(validMeasurement(zero)).toBe(true);
    const ev = must(buildEvidence(baseRaw(), zero));
    expect(ev.metrics).not.toBeNull();
    expect(ev.visibleMs).toBe(0);
    expect(ev.keyIntervals).toBe(0);
    expect(ev.independentActions).toBe(0);
    expect(ev.transitionCount).toBe(0);

    expect(buildEvidence(baseRaw(), {})).toBeNull();
    expect(buildEvidence(baseRaw(), { ...zero, version: 3 })).toBeNull();
    expect(buildEvidence(baseRaw(), measurement([], [], 1000, "other-op"))).toBeNull();
  });

  it("corresponds to summarize metrics and derives counts without extra fields", () => {
    const m = richMeasurement();
    expect(validMeasurement(m)).toBe(true);
    const s = summarize(m);
    const ev = must(buildEvidence(baseRaw(), m));

    expect(ev.metrics).toEqual(s.metrics);
    expect(ev.methods).toEqual(s.sequence.methods);
    expect(ev.methods).not.toBe(s.sequence.methods);
    expect(ev.keyIntervals).toBe(s.keys.intervals.length);
    expect(ev.transitionCount).toBe(s.sequence.transitions.length);
    expect(ev.activeMoveBuckets).toBe(2);
    expect(ev.activeScrollBuckets).toBe(2);
    expect(ev.visibleMs).toBe(500);
    expect(ev.independentActions).toBe(4);

    expect(Object.keys(ev).sort()).toEqual(
      [
        "boundary",
        "metrics",
        "methods",
        "keyIntervals",
        "activeMoveBuckets",
        "activeScrollBuckets",
        "visibleMs",
        "independentActions",
        "transitionCount",
      ].sort()
    );
    expect("buckets" in ev).toBe(false);
    expect("marks" in ev).toBe(false);
    const metrics = must(ev.metrics);
    expect("operationId" in metrics).toBe(false);
    expect("intervals" in metrics).toBe(false);
  });

  it("counts visible union, unclosed intervals and standalone activations", () => {
    const unclosed = must(buildEvidence(baseRaw(), measurement([
      mk(700, "hidden", "unknown"),
      mk(800, "hidden", "unknown"),
    ])));
    expect(unclosed.visibleMs).toBe(700);

    const inPress = must(buildEvidence(baseRaw(), measurement([
      mk(10, "press", "mouse"),
      mk(20, "activate", "mouse"),
      mk(30, "release", "mouse"),
      mk(40, "activate", "unknown"),
      mk(50, "cancel", "mouse"),
      mk(60, "activate", "keyboard"),
    ])));
    expect(inPress.independentActions).toBe(2);
  });

  it("deduplicates keyboard and touch activation sequences", () => {
    const keyThenActivate = must(buildEvidence(baseRaw(), measurement([
      mk(100, "key", "keyboard"),
      mk(120, "activate", "keyboard"),
    ])));
    expect(keyThenActivate.independentActions).toBe(1);

    const touchTap = must(buildEvidence(baseRaw(), measurement([
      mk(100, "press", "touch"),
      mk(150, "release", "touch"),
      mk(151, "activate", "touch"),
    ])));
    expect(touchTap.independentActions).toBe(1);

    const afterBlur = must(buildEvidence(baseRaw(), measurement([
      mk(100, "press", "mouse"),
      mk(200, "blur", "unknown"),
      mk(300, "activate", "mouse"),
    ])));
    expect(afterBlur.independentActions).toBe(2);

    const afterHidden = must(buildEvidence(baseRaw(), measurement([
      mk(100, "press", "mouse"),
      mk(200, "hidden", "unknown"),
      mk(300, "activate", "mouse"),
    ])));
    expect(afterHidden.independentActions).toBe(2);
  });

  it("is deeply frozen and isolated from input mutation", () => {
    const raw = baseRaw();
    const m = richMeasurement();
    const ev = must(buildEvidence(raw, m));
    const s = summarize(m);
    const methodsBefore = [...ev.methods];
    const seqBefore = ev.boundary.seq;

    raw.operationId = "changed-op";
    raw.seq = 99;
    m.marks.push(mk(950, "hidden", "unknown"));
    m.buckets.length = 0;
    m.durationMs = 0;

    expect(ev.boundary.operationId).toBe("op-1");
    expect(ev.boundary.seq).toBe(seqBefore);
    expect(ev.metrics).toEqual(s.metrics);
    expect(ev.methods).toEqual(methodsBefore);
    expect(ev.visibleMs).toBe(500);

    expect(Object.isFrozen(ev)).toBe(true);
    expect(Object.isFrozen(ev.boundary)).toBe(true);
    expect(Object.isFrozen(ev.methods)).toBe(true);
    const metrics = must(ev.metrics);
    const dur = metrics.durationMs;
    expect(Object.isFrozen(metrics)).toBe(true);
    expect(Object.isFrozen(dur)).toBe(true);

    expect(Reflect.set(ev.boundary, "seq", 123)).toBe(false);
    expect(Reflect.set(ev.methods, 0, "pen")).toBe(false);
    expect(Reflect.set(metrics, "path", null)).toBe(false);
    expect(Reflect.set(dur, "value", 999999)).toBe(false);
    expect(ev.boundary.seq).toBe(seqBefore);
    expect(dur.value).toBe(s.metrics.durationMs.value);
    expect(ev.methods).toEqual(methodsBefore);
  });
});
