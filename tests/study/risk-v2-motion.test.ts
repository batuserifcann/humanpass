import { describe, expect, it } from "vitest";
import { validMeasurement } from "@/lib/study/measurement-contract";
import type { Bucket, Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { motionFeatures } from "@/lib/risk/v2/motion";

function bucket(at: number, path: number, extra: Partial<Bucket> = {}): Bucket {
  return {
    at,
    ms: 100,
    path,
    moves: 1,
    turns: 0,
    scroll: 0,
    travel: 0,
    scrolls: 0,
    drag: 0,
    ...extra,
  };
}

function measurement(buckets: Bucket[], durationMs: number): Measurement {
  const value: Measurement = {
    version: 2,
    operationId: "motion-test",
    durationMs,
    buckets,
    marks: [],
  };
  expect(validMeasurement(value)).toBe(true);
  return value;
}

function features(m: Measurement) {
  const metrics = summarize(m).metrics;
  const active = m.buckets.filter((b) => b.moves > 0).length;
  return motionFeatures(metrics, active);
}

describe("motionFeatures", () => {
  it("measures constant velocity with zero acceleration", () => {
    const m = measurement([bucket(0, 10), bucket(100, 10), bucket(200, 10)], 300);
    const f = features(m);

    expect(f.fact).toEqual({ status: "measured", n: 3, source: "movement" });
    expect(f.speed).toBe(100);
    expect(f.path).toBe(30);
    expect(f.turns).toBe(0);
    expect(f.acceleration).toBe(0);
  });

  it("counts turns without inferring angle or direction", () => {
    const m = measurement([bucket(0, 10, { turns: 1 }), bucket(100, 10, { turns: 1 })], 200);
    const f = features(m);

    expect(f.fact.status).toBe("measured");
    expect(f.turns).toBe(2);
    expect(f.path).toBe(20);
  });

  it("reports zero distance as measured zero speed", () => {
    const m = measurement([bucket(0, 0), bucket(100, 0)], 200);
    const f = features(m);

    expect(f.fact.status).toBe("measured");
    expect(f.speed).toBe(0);
    expect(f.path).toBe(0);
  });

  it("keeps measured speed but omits acceleration for one active window", () => {
    const m = measurement([bucket(0, 10)], 100);
    const f = features(m);

    expect(f.fact).toEqual({ status: "measured", n: 1, source: "movement" });
    expect(f.speed).toBe(100);
    expect(f.path).toBe(10);
    expect(f.acceleration).toBeNull();
  });

  it("measures the pause across a gap between active windows", () => {
    const m = measurement([bucket(0, 10), bucket(200, 10)], 300);
    const f = features(m);

    expect(f.fact.n).toBe(2);
    expect(f.pauseMs).toBe(100);
    expect(f.speed).toBeCloseTo(20 / 0.3);
    expect(f.acceleration).toBeNull();
  });

  it("returns nulls when there is no motion even with scrolling", () => {
    const scroll = { moves: 0, scroll: 5, travel: 5, scrolls: 1 };
    const m = measurement([bucket(0, 0, scroll), bucket(100, 0, scroll)], 200);
    const f = features(m);

    expect(f.fact).toEqual({ status: "not_applicable", n: 0, source: "movement" });
    expect(f.speed).toBeNull();
    expect(f.turns).toBeNull();
    expect(f.path).toBeNull();
    expect(f.acceleration).toBeNull();
    expect(f.pauseMs).toBeNull();
    expect(f.dragMs).toBeNull();
  });
});
