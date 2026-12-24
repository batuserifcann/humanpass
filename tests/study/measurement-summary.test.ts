import { describe, expect, it } from "vitest";
import { validMeasurement } from "@/lib/study/measurement-contract";
import type { Bucket, Mark, Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";

function b(at: number, moves = 0, path = 0, extra: Partial<Bucket> = {}): Bucket {
  return { at, ms: 100, path, moves, turns: 0, scroll: 0, travel: 0, scrolls: 0, drag: 0, ...extra };
}

function mk(at: number, kind: Mark["kind"], method: Mark["method"] = "mouse"): Mark {
  return { at, kind, method };
}

function measure(buckets: Bucket[], marks: Mark[] = [], durationMs = 1000): Measurement {
  const m: Measurement = { version: 2, operationId: "test-op", durationMs, buckets, marks };
  expect(validMeasurement(m)).toBe(true);
  return m;
}

describe("summarize", () => {
  it("sums pauses between active windows and ignores leading or trailing inactivity", () => {
    const r = summarize(
      measure(
        [
          b(0),
          b(100, 2, 40),
          b(200),
          b(300),
          b(500, 0, 0, { scrolls: 1, travel: 25, scroll: 25 }),
          b(600),
          b(700),
        ],
        [],
        800
      )
    );
    expect(r.pauseMs).toBe(300);
    expect(r.moves).toBe(2);
    expect(r.scrolls).toBe(1);
    expect(r.path).toBe(40);
    expect(r.travel).toBe(25);
    expect(r.quality.motion).toBe("measured");
    expect(r.quality.scroll).toBe("measured");
  });

  it("counts sparse missing windows between active windows as pause", () => {
    const r = summarize(measure([b(0, 1, 10), b(300, 1, 10)], [], 400));
    expect(r.pauseMs).toBe(200);
    expect(r.accelerations).toEqual([]);
    expect(r.quality.acceleration).toBe("insufficient");
    expect(r.quality.motion).toBe("measured");
  });

  it("measures zero acceleration at constant speed", () => {
    const r = summarize(measure([b(0, 2, 20), b(100, 2, 20), b(200, 2, 20)], [], 300));
    expect(r.speed).toBeCloseTo(200);
    expect(r.accelerations).toEqual([0, 0]);
    expect(r.pauseMs).toBe(0);
    expect(r.quality.acceleration).toBe("measured");
  });

  it("keeps blur and hidden out of pauseMs", () => {
    const r = summarize(
      measure(
        [b(0, 1, 10), b(100, 1, 10)],
        [
          mk(20, "blur", "keyboard"),
          mk(40, "hidden", "unknown"),
          mk(80, "focus", "keyboard"),
          mk(90, "visible", "unknown"),
        ],
        200
      )
    );
    expect(r.pauseMs).toBe(0);
    expect(r.sequence.blurMs).toBe(60);
    expect(r.sequence.hiddenMs).toBe(50);
  });

  it("bases reaction on sequence.reactionMs", () => {
    const measured = summarize(
      measure([b(0, 1, 10)], [mk(50, "cue"), mk(100, "blur"), mk(200, "input")], 300)
    );
    expect(measured.sequence.reactionMs).toBe(150);
    expect(measured.quality.reaction).toBe("measured");
    expect(summarize(measure([b(0)], [mk(20, "cue")], 100)).quality.reaction).toBe("insufficient");
    expect(summarize(measure([b(0)], [mk(20, "input")], 100)).quality.reaction).toBe("not_applicable");
  });

  it("marks a single key insufficient and absent inputs not_applicable", () => {
    const r = summarize(measure([b(0)], [mk(10, "key", "keyboard")], 100));
    expect(r.quality.keyboard).toBe("insufficient");
    expect(r.quality).toMatchObject({
      motion: "not_applicable",
      acceleration: "not_applicable",
      touch: "not_applicable",
      scroll: "not_applicable",
      reaction: "not_applicable",
    });
    expect(
      summarize(measure([b(0), b(100)], [mk(10, "key", "keyboard"), mk(60, "key", "keyboard")], 200)).quality
        .keyboard
    ).toBe("measured");
    expect(summarize(measure([b(0)], [mk(10, "input", "unknown")], 100)).quality.keyboard).toBe("unknown");
  });

  it("measures touch only from contact.touchMs and treats cancellation as insufficient", () => {
    const ok = summarize(measure([b(0)], [mk(10, "press", "touch"), mk(60, "release", "touch")], 100));
    expect(ok.contact.touchMs.length).toBeGreaterThan(0);
    expect(ok.quality.touch).toBe("measured");

    const cancelled = summarize(measure([b(0)], [mk(10, "press", "touch"), mk(50, "cancel", "touch")], 100));
    expect(cancelled.contact.touchMs).toHaveLength(0);
    expect(cancelled.quality.touch).toBe("insufficient");

    const orphan = summarize(measure([b(0)], [mk(10, "release", "touch")], 100));
    expect(orphan.quality.touch).not.toBe("measured");
    expect(summarize(measure([b(0)], [mk(10, "press", "unknown")], 100)).quality.touch).toBe("unknown");
  });

  it("marks motion, acceleration and scroll not_applicable when no buckets are recorded", () => {
    const r = summarize(measure([], [], 300));
    expect(r.quality).toMatchObject({
      motion: "not_applicable",
      acceleration: "not_applicable",
      scroll: "not_applicable",
    });
    expect(r.quality.keyboard).toBe("not_applicable");
    expect(r.quality.touch).toBe("not_applicable");
    expect(r.quality.reaction).toBe("not_applicable");
  });

  it("computes exact nonzero acceleration between contiguous active buckets", () => {
    const r = summarize(measure([b(0, 1, 10), b(100, 1, 20), b(200, 1, 50)], [], 300));
    expect(r.accelerations).toEqual([1000, 3000]);
    expect(r.pauseMs).toBe(0);
    expect(r.quality.acceleration).toBe("measured");
  });

  it("does not compute acceleration across gaps between active buckets", () => {
    const r = summarize(measure([b(0, 1, 10), b(100, 1, 20), b(300, 1, 50), b(400, 1, 60)], [], 500));
    expect(r.accelerations).toEqual([1000, 1000]);
    expect(r.pauseMs).toBe(100);
  });
});
