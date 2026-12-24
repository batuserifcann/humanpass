import { describe, expect, it } from "vitest";
import type { Mark, Method } from "@/lib/study/measurement-contract";
import { contactStats } from "@/lib/study/measurement-contact";

type Row = [number, Mark["kind"], Method?];

function seq(...rows: Row[]): Mark[] {
  return rows.map(([at, kind, method = "touch"]) => ({ at, kind, method }));
}

describe("contactStats", () => {
  it("pairs touch contact and counts touch and keyboard activations without release duration", () => {
    const s = contactStats(
      seq([100, "press"], [150, "release"], [160, "activate"], [200, "activate", "keyboard"])
    );
    expect(s).toEqual({ durations: [50], cancelled: 0, activations: 2, touchMs: [50] });
  });

  it("never treats activate as release for an open press", () => {
    const s = contactStats(
      seq([10, "press", "mouse"], [20, "activate", "keyboard"], [40, "release", "mouse"])
    );
    expect(s.durations).toEqual([30]);
    expect(s.touchMs).toEqual([]);
    expect(s.activations).toBe(1);
  });

  it("measures two rapid contacts and pairs interleaved methods separately", () => {
    const rapid = contactStats(
      seq([0, "press"], [20, "release"], [20, "activate"], [30, "press"], [55, "release"], [55, "activate"])
    );
    expect(rapid.durations).toEqual([20, 25]);
    expect(rapid.touchMs).toEqual([20, 25]);
    expect(rapid.activations).toBe(2);
    expect(rapid.cancelled).toBe(0);

    const inter = contactStats(
      seq([0, "press", "touch"], [5, "press", "mouse"], [30, "release", "touch"], [45, "release", "mouse"])
    );
    expect(inter.durations).toEqual([30, 40]);
    expect(inter.touchMs).toEqual([30]);
  });

  it("handles cancel, blur and hidden resets without phantom durations", () => {
    const s = contactStats(
      seq(
        [10, "press"],
        [25, "cancel"],
        [30, "release"],
        [40, "cancel"],
        [50, "press", "mouse"],
        [60, "press"],
        [70, "blur", "mouse"],
        [80, "release", "mouse"],
        [90, "release"],
        [100, "press", "mouse"],
        [110, "hidden"],
        [120, "release", "mouse"]
      )
    );
    expect(s).toEqual({ durations: [], cancelled: 4, activations: 0, touchMs: [] });
  });
});
