import { describe, expect, it } from "vitest";
import { Motion } from "@/lib/study/measurement-motion";
import { scroll } from "@/lib/study/measurement-scroll";
import { validMeasurement } from "@/lib/study/measurement-contract";
import { Windows } from "@/lib/study/measurement-windows";

function measurement(w: Windows, durationMs: number) {
  const m = {
    version: 2 as const,
    operationId: "win_test",
    durationMs,
    buckets: w.finish(durationMs),
    marks: [],
  };
  expect(validMeasurement(m)).toBe(true);
  return m.buckets;
}

describe("Windows", () => {
  it("places 0, 99, 100 and 250 into windows with float distances", () => {
    const w = new Windows();
    const motion = new Motion(w);
    motion.move(0, 1.5, 2, false);
    motion.move(99, -1.5, -2, true);
    scroll(w, 99, -3.5);
    motion.move(100, 3, 4, true);
    motion.move(250, 0.5, 0, false);
    const buckets = measurement(w, 300);
    expect(buckets.map((b) => [b.at, b.ms])).toEqual([
      [0, 100],
      [100, 100],
      [200, 100],
    ]);
    expect(buckets[0]).toMatchObject({
      moves: 2,
      turns: 1,
      path: 5,
      drag: 2.5,
      scroll: -3.5,
      travel: 3.5,
      scrolls: 1,
    });
    expect(buckets[1]).toMatchObject({ moves: 1, path: 5, drag: 5, turns: 1 });
    expect(buckets[2]).toMatchObject({ moves: 1, path: 0.5 });
  });
  it("merges exact end alone into the final window", () => {
    const w = new Windows();
    new Motion(w).move(200, 1.5, 2, false);
    const buckets = measurement(w, 200);
    expect(buckets).toHaveLength(1);
    expect(buckets[0]).toMatchObject({ at: 100, ms: 100, moves: 1, path: 2.5 });
  });
  it("keeps sparse buckets and clips final window ms", () => {
    const w = new Windows();
    scroll(w, 250, 4.25);
    const buckets = measurement(w, 275);
    expect(buckets).toHaveLength(1);
    expect(buckets[0]).toMatchObject({ at: 200, ms: 75, scroll: 4.25, travel: 4.25, scrolls: 1 });
  });
  it("pure finish is empty and finish is non-mutating", () => {
    const w = new Windows();
    expect(measurement(w, 500)).toEqual([]);
    expect(w.finish(0)).toEqual([]);
    new Motion(w).move(10, 1.25, 0, false);
    const once = w.finish(120);
    expect(w.finish(120)).toEqual(once);
    expect(measurement(w, 120)).toEqual(once);
  });
});
