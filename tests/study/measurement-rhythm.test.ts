import { describe, expect, it } from "vitest";
import type { Bucket } from "@/lib/study/measurement-contract";
import { validMeasurement } from "@/lib/study/measurement-contract";
import { Motion } from "@/lib/study/measurement-motion";
import { scroll } from "@/lib/study/measurement-scroll";
import { Windows } from "@/lib/study/measurement-windows";

const baseBucket: Bucket = {
  at: 0,
  ms: 100,
  path: 0,
  moves: 0,
  turns: 0,
  scroll: 0,
  travel: 0,
  scrolls: 0,
  drag: 0,
};

function wrap(buckets: unknown[], durationMs = 100) {
  return { version: 2, operationId: "rhythm", durationMs, buckets, marks: [] };
}

describe("measurement rhythm", () => {
  it("records scroll times and reversals across buckets and rapid reversals", () => {
    const w = new Windows();
    scroll(w, 10, 1);
    scroll(w, 40, 2);
    scroll(w, 90, -1);
    scroll(w, 105, 0.5);
    scroll(w, 108, -0.5);
    scroll(w, 115, -0.25);

    const [a, b] = w.finish(200);
    expect(a).toMatchObject({
      at: 0,
      ms: 100,
      scroll: 2,
      travel: 4,
      scrolls: 3,
      scrollTurns: 1,
      scrollFirstMs: 10,
      scrollLastMs: 90,
    });
    expect(b).toMatchObject({
      at: 100,
      ms: 100,
      scrolls: 3,
      scrollTurns: 2,
      scrollFirstMs: 105,
      scrollLastMs: 115,
    });
    expect(b.scroll).toBeCloseTo(-0.25);
    expect(b.travel).toBeCloseTo(1.25);
    expect(validMeasurement(wrap([a, b], 200))).toBe(true);
  });

  it("counts every rapid reversal even when net scroll is zero", () => {
    const w = new Windows();
    scroll(w, 5, 1);
    scroll(w, 6, -1);
    scroll(w, 7, 1);
    scroll(w, 8, -1);

    const [b] = w.finish(100);
    expect(b).toMatchObject({
      scroll: 0,
      travel: 4,
      scrolls: 4,
      scrollTurns: 3,
      scrollFirstMs: 5,
      scrollLastMs: 8,
    });
  });

  it("preserves exact 100 ms boundary merge and inclusive final timestamp", () => {
    const w = new Windows();
    scroll(w, 20, 1);
    scroll(w, 90, 1);
    scroll(w, 100, -1);

    const buckets = w.finish(100);
    expect(buckets).toEqual([
      {
        at: 0,
        ms: 100,
        path: 0,
        moves: 0,
        turns: 0,
        scroll: 1,
        travel: 3,
        scrolls: 3,
        drag: 0,
        scrollTurns: 1,
        scrollFirstMs: 20,
        scrollLastMs: 100,
      },
    ]);
    expect(validMeasurement(wrap(buckets, 100))).toBe(true);
  });

  it("splits held dragMs across buckets and resets its clock on pointerdown", () => {
    const w = new Windows();
    const m = new Motion(w);
    m.reset(20);
    m.move(50, 1, 0, true);
    m.move(120, 1, 0, true);
    m.move(150, 1, 0, false);
    m.reset(160);
    m.move(170, 1, 0, true);

    const [a, b] = w.finish(200);
    expect(a.dragMs).toBe(80);
    expect(b.dragMs).toBe(30);
    expect(a.path).toBeCloseTo(1);
    expect(b.path).toBeCloseTo(3);
    expect(a).not.toHaveProperty("scrollFirstMs");
    expect(validMeasurement(wrap([a, b], 200))).toBe(true);
  });

  it("handles zero delta time without emitting dragMs", () => {
    const w = new Windows();
    const m = new Motion(w);
    m.reset(10);
    m.move(10, 1, 0, true);
    m.move(10, 1, 0, true);

    const [b] = w.finish(100);
    expect(b.path).toBeCloseTo(2);
    expect(b).not.toHaveProperty("dragMs");
  });

  it("omits optional fields and preserves exact old bucket shape when inactive", () => {
    const w = new Windows();
    const m = new Motion(w);
    m.move(5, 1, 0, false);

    expect(w.finish(100)).toEqual([
      {
        at: 0,
        ms: 100,
        path: 1,
        moves: 1,
        turns: 0,
        scroll: 0,
        travel: 0,
        scrolls: 0,
        drag: 0,
      },
    ]);
  });

  it("validates optional allowlist, scroll field groups, and bounds", () => {
    const scrollBase = { ...baseBucket, scroll: 1, travel: 1, scrolls: 1 };
    const meta = { scrollTurns: 1, scrollFirstMs: 0, scrollLastMs: 100 };

    expect(validMeasurement(wrap([{ ...scrollBase, ...meta }]))).toBe(true);
    expect(validMeasurement(wrap([{ ...baseBucket, dragMs: 40 }]))).toBe(true);

    const invalid = [
      { ...scrollBase, scrollTurns: 1, scrollFirstMs: 0 },
      { ...scrollBase, scrollFirstMs: 0, scrollLastMs: 100 },
      { ...scrollBase, scrollTurns: 1, scrollLastMs: 100 },
      { ...scrollBase, ...meta, scrollTurns: -1 },
      { ...scrollBase, ...meta, scrollTurns: 1.5 },
      { ...scrollBase, ...meta, scrollFirstMs: -1 },
      { ...scrollBase, ...meta, scrollLastMs: 101 },
      { ...scrollBase, ...meta, scrollLastMs: 20.5 },
      { ...scrollBase, ...meta, scrollFirstMs: 60, scrollLastMs: 40 },
      { ...baseBucket, dragMs: -1 },
      { ...baseBucket, dragMs: 1.5 },
      { ...baseBucket, dragMs: 101 },
      { ...scrollBase, ...meta, scrollTurns: 2 },
      { ...baseBucket, extra: 1 },
    ];
    for (const bucket of invalid) {
      expect(validMeasurement(wrap([bucket]))).toBe(false);
    }

    const second = { ...scrollBase, ...meta, at: 100, scrollFirstMs: 100, scrollLastMs: 200 };
    expect(validMeasurement(wrap([second], 300))).toBe(true);
    expect(validMeasurement(wrap([{ ...second, scrollFirstMs: 99 }], 300))).toBe(false);
    expect(validMeasurement(wrap([{ ...second, scrollLastMs: 201 }], 300))).toBe(false);
    expect(validMeasurement(wrap([{ ...baseBucket, at: 200, ms: 50, dragMs: 50 }], 250))).toBe(true);
    expect(validMeasurement(wrap([{ ...baseBucket, at: 200, ms: 50, dragMs: 51 }], 250))).toBe(false);
  });
});
