import { describe, expect, it } from "vitest";
import { Motion } from "@/lib/study/measurement-motion";
import { Windows } from "@/lib/study/measurement-windows";

describe("Motion", () => {
  it("accumulates path rather than displacement on return to start", () => {
    const w = new Windows();
    const m = new Motion(w);
    m.move(10, 0.3, 0.4, false);
    m.move(20, -0.3, -0.4, false);

    const buckets = w.finish(100);
    expect(buckets).toHaveLength(1);
    expect(buckets[0].at).toBe(0);
    expect(buckets[0].path).toBeCloseTo(1);
    expect(buckets[0].moves).toBe(2);
    expect(buckets[0].turns).toBe(1);
    expect(buckets[0].drag).toBe(0);
  });

  it("counts orthogonal turns and ignores zero displacements", () => {
    const w = new Windows();
    const m = new Motion(w);
    m.move(10, 1, 0, false);
    m.move(20, 0, 0, false);
    m.move(30, 0, 1, false);

    const [b] = w.finish(100);
    expect(b.path).toBeCloseTo(2);
    expect(b.moves).toBe(2);
    expect(b.turns).toBe(1);
  });

  it("accumulates drag only while held and clears direction on reset", () => {
    const w = new Windows();
    const m = new Motion(w);
    m.move(10, 0.3, 0.4, true);
    m.reset();
    m.move(20, 0.4, -0.3, true);
    m.move(30, -0.4, 0.3, false);

    const [b] = w.finish(100);
    expect(b.path).toBeCloseTo(1.5);
    expect(b.drag).toBeCloseTo(1);
    expect(b.moves).toBe(3);
    expect(b.turns).toBe(1);
  });
});
