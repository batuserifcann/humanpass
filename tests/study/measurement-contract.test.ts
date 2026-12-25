import { describe, expect, it } from "vitest";
import { validMeasurement } from "@/lib/study/measurement-contract";
import type { Bucket, Measurement } from "@/lib/study/measurement-contract";

function makeBucket(patch: Partial<Bucket> = {}): Bucket {
  return {
    at: 0,
    ms: 100,
    path: 12.5,
    moves: 3,
    turns: 1,
    scroll: -2.5,
    travel: 4.5,
    scrolls: 2,
    drag: 5.25,
    ...patch,
  };
}

function makeMeasurement(patch: Partial<Measurement> = {}): Measurement {
  return {
    version: 2,
    operationId: "op_1",
    durationMs: 200,
    buckets: [makeBucket()],
    marks: [{ at: 10, kind: "press", method: "mouse" }],
    ...patch,
  };
}

function validBucket(patch: Partial<Bucket> = {}, durationMs = 200): boolean {
  return validMeasurement(makeMeasurement({ durationMs, buckets: [makeBucket(patch)] }));
}

describe("validMeasurement", () => {
  it("accepts fractional metrics, signed fractional scroll, and 1e6 bounds", () => {
    expect(validMeasurement(makeMeasurement())).toBe(true);
    expect(validBucket({ path: 0.125, drag: 0.0625, travel: 0.75, scroll: -0.5 })).toBe(true);
    expect(
      validBucket({
        path: 1_000_000,
        drag: 1_000_000,
        travel: 1_000_000,
        scroll: -1_000_000,
        moves: 1_000_000,
        turns: 1_000_000,
        scrolls: 1_000_000,
      })
    ).toBe(true);
  });

  it("rejects non-finite, negative, and oversized float metrics", () => {
    const keys = ["path", "drag", "travel"] as const;
    for (const key of keys) {
      for (const value of [NaN, Infinity, -Infinity, -0.5, 1_000_001]) {
        const patch: Partial<Bucket> = {};
        patch[key] = value;
        expect(validBucket(patch)).toBe(false);
      }
    }
    for (const value of [NaN, Infinity, -Infinity, 1_000_001, -1_000_001]) {
      expect(validBucket({ scroll: value })).toBe(false);
    }
  });

  it("enforces integer counts <= 1e6 and cross-field bounds", () => {
    const keys = ["moves", "turns", "scrolls"] as const;
    for (const key of keys) {
      for (const value of [-1, 0.5, 1_000_001, NaN, Infinity]) {
        const patch: Partial<Bucket> = {};
        patch[key] = value;
        expect(validBucket(patch)).toBe(false);
      }
    }
    expect(validBucket({ moves: 2, turns: 3 })).toBe(false);
    expect(validBucket({ drag: 13, path: 12.5 })).toBe(false);
    expect(validBucket({ scroll: 5, travel: 4.5 })).toBe(false);
    expect(validBucket({ scroll: -5, travel: 4.5 })).toBe(false);
  });

  it("checks zero counts against zero path and travel", () => {
    expect(validBucket({ moves: 0, turns: 0, drag: 0, path: 0, scrolls: 0, travel: 0, scroll: 0 })).toBe(
      true
    );
    expect(validBucket({ moves: 0, turns: 0, drag: 0, path: 1 })).toBe(false);
    expect(validBucket({ scrolls: 0, travel: 2, scroll: 1 })).toBe(false);
  });

  it("checks ms, time alignment/ordering, duration, and mark times", () => {
    expect(validBucket({ at: 100, ms: 50 }, 150)).toBe(true);
    expect(validBucket({ at: 100, ms: 100 }, 150)).toBe(false);
    expect(validBucket({ ms: 99 })).toBe(false);
    expect(validBucket({ at: 50 })).toBe(false);
    expect(validBucket({ at: -100 })).toBe(false);
    expect(validBucket({ at: 200 })).toBe(false);
    expect(
      validMeasurement(
        makeMeasurement({
          buckets: [makeBucket({ at: 100 }), makeBucket({ at: 100 })],
        })
      )
    ).toBe(false);
    expect(validMeasurement(makeMeasurement({ durationMs: -1 }))).toBe(false);
    expect(validMeasurement(makeMeasurement({ durationMs: 1_800_001 }))).toBe(false);
    expect(
      validMeasurement(
        makeMeasurement({
          marks: [
            { at: 20, kind: "key", method: "keyboard" },
            { at: 10, kind: "key", method: "keyboard" },
          ],
        })
      )
    ).toBe(false);
    expect(
      validMeasurement(
        makeMeasurement({
          marks: [{ at: 201, kind: "key", method: "keyboard" }],
        })
      )
    ).toBe(false);
  });

  it("rejects forbidden fields on measurements, buckets, and marks", () => {
    expect(validMeasurement({ ...makeMeasurement(), extra: true })).toBe(false);
    expect(validMeasurement({ ...makeMeasurement(), buckets: [{ ...makeBucket(), extra: 1 }] })).toBe(false);
    expect(
      validMeasurement({
        ...makeMeasurement(),
        marks: [{ at: 10, kind: "press", method: "mouse", extra: 1 }],
      })
    ).toBe(false);
  });
});
