import { describe, expect, it } from "vitest";
import type { Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { keyboardFeatures, timingFeatures } from "@/lib/risk/v2/rhythm";

type Kind = "cue" | "key" | "repeat" | "bulk" | "blur" | "focus" | "input";

const mark = (kind: Kind, at: number, method: "keyboard" | "unknown" = "keyboard") => ({
  kind,
  method,
  at,
});

const measurement = (marks: Measurement["marks"]): Measurement => ({
  version: 2,
  operationId: "o",
  durationMs: 300,
  marks,
  buckets: [],
});

describe("risk v2 rhythm adapters", () => {
  it("single key has zero valid intervals", () => {
    const s = summarize(measurement([mark("key", 100)]));
    const f = keyboardFeatures(s.metrics, s.keys.intervals.length);
    expect(f.fact).toEqual({
      status: s.metrics.keyMeanMs.status,
      n: s.keys.intervals.length,
      source: "keyboard",
    });
    expect(f.fact.n).toBe(0);
    expect(f.keyMeanMs).toBeNull();
    expect(f.keyWaitMaxMs).toBeNull();
    expect(f.bulk).toBe(0);
    expect(f.repeats).toBe(0);
  });

  it("auto repeat counts repeats but not key intervals", () => {
    const s = summarize(
      measurement([
        mark("key", 100),
        mark("key", 150),
        mark("repeat", 170),
        mark("key", 200),
        mark("repeat", 220),
      ])
    );
    const f = keyboardFeatures(s.metrics, s.keys.intervals.length);
    expect(f.fact.n).toBe(s.keys.intervals.length);
    expect(f.fact.n).toBe(2);
    expect(f.keyMeanMs).toBe(50);
    expect(f.keyWaitMaxMs).toBe(50);
    expect(f.repeats).toBe(2);
    expect(f.bulk).toBe(0);
  });

  it("bulk and unknown input reset key intervals", () => {
    const s = summarize(
      measurement([
        mark("key", 10),
        mark("key", 30),
        mark("bulk", 50),
        mark("key", 90),
        mark("input", 120, "unknown"),
        mark("key", 200),
        mark("key", 250),
      ])
    );
    const f = keyboardFeatures(s.metrics, s.keys.intervals.length);
    expect(f.fact.n).toBe(s.keys.intervals.length);
    expect(f.fact.n).toBe(2);
    expect(f.keyMeanMs).toBe(35);
    expect(f.keyWaitMaxMs).toBe(50);
    expect(f.bulk).toBe(1);
    expect(f.fact.source).toBe("keyboard");
  });

  it("focus break resets key intervals across blur", () => {
    const s = summarize(
      measurement([
        mark("key", 100),
        mark("blur", 120),
        mark("focus", 200),
        mark("key", 220),
        mark("key", 260),
      ])
    );
    const f = keyboardFeatures(s.metrics, s.keys.intervals.length);
    expect(f.fact.n).toBe(s.keys.intervals.length);
    expect(f.fact.n).toBe(1);
    expect(f.keyMeanMs).toBe(40);
    expect(f.keyWaitMaxMs).toBe(40);
  });

  it("measures zero reaction and zero key mean as measured", () => {
    const s = summarize(
      measurement([mark("cue", 100), mark("key", 100), mark("key", 100)])
    );
    const k = keyboardFeatures(s.metrics, s.keys.intervals.length);
    const t = timingFeatures(s.metrics, 300);
    expect(k.keyMeanMs).toBe(0);
    expect(k.fact.n).toBe(s.keys.intervals.length);
    expect(t.reactionMs).toBe(0);
    expect(t.fact).toEqual({ status: "measured", n: 1, source: "timing" });
    expect(t.durationMs).toBe(300);
    expect(t.visibleMs).toBe(300);
  });

  it("hidden whole task with visibleMs 0 is insufficient", () => {
    const s = summarize(measurement([]));
    const t = timingFeatures(s.metrics, 0);
    expect(t.fact).toEqual({ status: "insufficient", n: 0, source: "timing" });
    expect(t.reactionMs).toBeNull();
    expect(t.durationMs).toBe(300);
    expect(t.visibleMs).toBe(0);
    expect(timingFeatures(s.metrics, 300).fact.status).toBe(
      s.metrics.reactionMs.status
    );
  });

  it("no cue yields null reaction and non-measured status", () => {
    const s = summarize(measurement([mark("key", 50), mark("key", 90)]));
    const t = timingFeatures(s.metrics, 300);
    expect(t.reactionMs).toBeNull();
    expect(t.fact).toEqual({
      status: s.metrics.reactionMs.status,
      n: 0,
      source: "timing",
    });
    expect(t.fact.status).not.toBe("measured");
    expect(t.durationMs).toBe(300);
  });
});
