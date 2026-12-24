import { describe, expect, it } from "vitest";
import { Windows } from "@/lib/study/measurement-windows";
import { scroll } from "@/lib/study/measurement-scroll";

describe("scroll", () => {
  it("accumulates rapid opposing scrolls into net, travel, and count", () => {
    const w = new Windows();
    scroll(w, 5, 0.5);
    scroll(w, 15, -0.5);
    scroll(w, 25, 0.25);
    scroll(w, 35, -0.25);

    const buckets = w.finish(200);
    expect(buckets).toHaveLength(1);
    expect(buckets[0]).toMatchObject({ at: 0, ms: 100, scrolls: 4 });
    expect(buckets[0].scroll).toBeCloseTo(0);
    expect(buckets[0].travel).toBeCloseTo(1.5);
  });

  it("ignores zero and non-finite deltas without creating buckets", () => {
    const w = new Windows();
    scroll(w, 10, 0);
    scroll(w, 10, Number.NaN);
    scroll(w, 10, Number.POSITIVE_INFINITY);
    scroll(w, 10, Number.NEGATIVE_INFINITY);
    expect(w.finish(100)).toEqual([]);
  });
});
