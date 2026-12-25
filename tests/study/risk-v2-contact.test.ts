import { describe, expect, it } from "vitest";
import type { Mark, Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { contactFeatures, scrollFeatures } from "@/lib/risk/v2/contact";

type Kind = "press" | "release" | "activate" | "cancel";
type Bucket = Measurement["buckets"][number];

const measure = (
  input: readonly (readonly [Kind, number])[],
  buckets: Bucket[] = []
): Measurement => ({
  version: 2,
  operationId: "o",
  durationMs: 300,
  marks: input.map(([kind, at]): Mark => ({ kind, method: "touch", at })),
  buckets,
});

const bucket = (at: number, scroll = 1): Bucket => ({
  at,
  ms: 100,
  path: 0,
  moves: 0,
  turns: 0,
  scroll,
  travel: 1,
  scrolls: 1,
  drag: 0,
});

describe("risk v2 contact and scroll features", () => {
  it("does not double count a touch activation", () => {
    const m = measure([
      ["press", 0],
      ["release", 100],
      ["activate", 100],
    ]);
    expect(contactFeatures(summarize(m).metrics)).toEqual({
      fact: { status: "measured", n: 1, source: "contact" },
      pressMeanMs: 100,
      touchMeanMs: 100,
      activations: 1,
      cancellations: 0,
    });
  });

  it("marks cancelled-only contact as insufficient with zero completed pairs", () => {
    const m = measure([
      ["press", 10],
      ["cancel", 40],
    ]);
    expect(contactFeatures(summarize(m).metrics)).toEqual({
      fact: { status: "insufficient", n: 0, source: "contact" },
      pressMeanMs: null,
      touchMeanMs: null,
      activations: 0,
      cancellations: 1,
    });
  });

  it("reports empty contact and scroll facts without events", () => {
    const s = summarize(measure([]));
    expect(contactFeatures(s.metrics)).toEqual({
      fact: { status: "not_applicable", n: 0, source: "contact" },
      pressMeanMs: null,
      touchMeanMs: null,
      activations: null,
      cancellations: null,
    });
    const scroll = scrollFeatures(s.metrics);
    expect(scroll.fact).toEqual({
      status: s.metrics.scrollSpeed.status,
      n: 0,
      source: "scroll",
    });
    expect(scroll).toMatchObject({
      travel: null,
      scrollSpeed: null,
      scrollTurns: null,
      scrollPauseMs: null,
    });
  });

  it("counts one scroll event and keeps multi-event fields null", () => {
    const s = summarize(measure([], [bucket(0)]));
    const f = scrollFeatures(s.metrics);
    expect(f.fact).toEqual({
      status: s.metrics.scrollSpeed.status,
      n: 1,
      source: "scroll",
    });
    expect(f.travel).toBe(1);
    expect(f.scrollSpeed).toBe(s.metrics.scrollSpeed.value);
    expect(f.scrollTurns).toBeNull();
    expect(f.scrollPauseMs).toBeNull();
  });

  it("counts opposite scrolls as events rather than net displacement", () => {
    const s = summarize(measure([], [bucket(0, 1), bucket(200, -1)]));
    const f = scrollFeatures(s.metrics);
    expect(f.fact).toEqual({
      status: s.metrics.scrollSpeed.status,
      n: 2,
      source: "scroll",
    });
    expect(f.travel).toBe(2);
    expect(f.scrollTurns).toBe(s.metrics.scrollTurns.value);
    expect(f.scrollPauseMs).toBe(100);
  });
});
