import { describe, expect, it } from "vitest";
import type { Mark, Measurement, Method } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { details, history, type DetailBucket } from "@/lib/study/measurement-details";

const mark = (at: number, kind: string, method: Method = "mouse"): Mark =>
  ({ at, kind, method }) as unknown as Mark;
const bkt = (at: number, p: Partial<DetailBucket> = {}): DetailBucket => ({
  at,
  ms: 100,
  path: 0,
  moves: 0,
  turns: 0,
  scroll: 0,
  travel: 0,
  scrolls: 0,
  drag: 0,
  ...p,
});
const meas = (buckets: DetailBucket[] = [], marks: Mark[] = [], durationMs = 1000): Measurement => ({
  version: 2,
  operationId: "op1",
  durationMs,
  buckets,
  marks,
});
const det = (m: Measurement) => details(m, summarize(m));

describe("details", () => {
  it("emits uniform metric entries and preserves zero", () => {
    const d = det(meas([bkt(0, { moves: 2, path: 0 })]));
    expect(d.speed).toEqual({ status: "measured", unit: "diagonals/s", n: 2, value: 0 });
    expect(d.path).toMatchObject({ status: "measured", value: 0 });
    for (const mt of Object.values(d)) {
      expect(["measured", "not_applicable", "insufficient", "unknown"]).toContain(mt.status);
      expect(typeof mt.unit).toBe("string");
      expect(Number.isInteger(mt.n) && mt.n >= 0).toBe(true);
      expect(mt.value === null).toBe(mt.status !== "measured");
    }
  });

  it("measures drag time, scroll reversals and absolute scroll span", () => {
    const d = det(
      meas([
        bkt(0, {
          dragMs: 0,
          scrollTurns: 0,
          scrolls: 1,
          scroll: 10,
          travel: 10,
          scrollFirstMs: 20,
          scrollLastMs: 80,
        }),
        bkt(300, {
          moves: 2,
          path: 30,
          drag: 30,
          dragMs: 30,
          scrollTurns: 2,
          scrolls: 2,
          scroll: 20,
          travel: 20,
          scrollFirstMs: 320,
          scrollLastMs: 380,
        }),
      ])
    );
    expect(d.dragMs).toMatchObject({ status: "measured", value: 30, n: 2 });
    expect(d.scrollTurns).toMatchObject({ status: "measured", value: 2, n: 2 });
    expect(d.scrollElapsedMs).toMatchObject({ status: "measured", value: 360, n: 2 });
    const zero = det(
      meas([bkt(100, { dragMs: 0, scrollTurns: 0, scrolls: 1, scrollFirstMs: 120, scrollLastMs: 120 })])
    );
    expect(zero.dragMs).toMatchObject({ status: "measured", value: 0 });
    expect(zero.scrollTurns).toMatchObject({ status: "measured", value: 0 });
    expect(zero.scrollElapsedMs).toMatchObject({ status: "measured", value: 0 });
  });

  it("distinguishes not_applicable, insufficient and unknown", () => {
    expect(det(meas()).dragMs).toMatchObject({ status: "not_applicable", value: null });
    const dragNoTime = det(meas([bkt(0, { path: 50, drag: 50, moves: 1 })]));
    expect(dragNoTime.dragMs).toMatchObject({ status: "insufficient", value: null });
    const scNoMeta = det(meas([bkt(0, { scrolls: 2, scroll: 10, travel: 10 })]));
    expect(scNoMeta.scrollTurns.status).toBe("insufficient");
    expect(scNoMeta.scrollElapsedMs.status).toBe("insufficient");
    const unk = det(meas([], [mark(5, "input", "unknown"), mark(6, "press", "unknown")]));
    expect(unk.keyMeanMs).toMatchObject({ status: "unknown", value: null });
    expect(unk.touchMeanMs).toMatchObject({ status: "unknown", value: null });
    expect(det(meas([], [mark(10, "key", "keyboard")])).keyWaitMaxMs.status).toBe("insufficient");
  });

  it("computes key wait max, repeats, bulk, first activate and idle gaps", () => {
    const d = det(
      meas(
        [],
        [
          mark(0, "activate"),
          mark(20, "repeat"),
          mark(30, "repeat"),
          mark(40, "bulk"),
          mark(100, "key", "keyboard"),
          mark(130, "key", "keyboard"),
          mark(500, "activate"),
        ]
      )
    );
    expect(d.keyWaitMaxMs).toMatchObject({ status: "measured", value: 30, n: 1 });
    expect(d.repeats).toMatchObject({ status: "measured", value: 2, unit: "count" });
    expect(d.bulk).toMatchObject({ status: "measured", value: 1, unit: "count" });
    expect(d.firstActivateMs).toMatchObject({ status: "measured", value: 0 });
    const none = det(meas([bkt(0, { moves: 1 })]));
    expect(none.repeats.value).toBe(0);
    expect(none.bulk.value).toBe(0);
    expect(none.firstActivateMs.status).toBe("not_applicable");
    const gaps = det(meas([bkt(0, { moves: 1 }), bkt(100), bkt(300, { moves: 1 })]));
    expect(gaps.pauseMs).toMatchObject({ status: "measured", value: 200, n: 1 });
    expect(gaps.idleGapMaxMs.value).toBe(200);
  });

  it("uses normalized units and separates missing metrics from observed zero", () => {
    const d = det(
      meas([
        bkt(0, { ms: 100, moves: 2, path: 1, scrolls: 2, travel: 0.5, scroll: 0.25 }),
        bkt(100, { ms: 100, moves: 2, path: 2 }),
      ])
    );
    expect(d.path).toMatchObject({ unit: "diagonals", value: 3 });
    expect(d.drag).toMatchObject({ unit: "diagonals", value: 0 });
    expect(d.speed).toMatchObject({ unit: "diagonals/s", value: 3 });
    expect(d.travel).toMatchObject({ unit: "vh", value: 0.5 });
    expect(d.scroll).toMatchObject({ unit: "vh", value: 0.25 });
    expect(d.scrollSpeed).toMatchObject({ unit: "vh/s", value: 0.5 });
    expect(d.acceleration).toMatchObject({ status: "measured", unit: "diagonals/s^2", value: 100, n: 1 });

    const missing = det(meas([bkt(0)]));
    for (const mt of [
      missing.path,
      missing.speed,
      missing.scroll,
      missing.scrollSpeed,
      missing.acceleration,
    ]) {
      expect(mt).toMatchObject({ status: "not_applicable", value: null });
    }
    const zero = det(meas([bkt(0, { moves: 2, path: 0, scrolls: 1, travel: 0, scroll: 0 })]));
    expect(zero.speed).toMatchObject({ status: "measured", value: 0 });
    expect(zero.scrollSpeed).toMatchObject({ status: "measured", value: 0 });
  });

  it("uses key intervals without bridging bulk input", () => {
    const d = det(
      meas(
        [],
        [
          mark(10, "key", "keyboard"),
          mark(30, "key", "keyboard"),
          mark(40, "bulk"),
          mark(100, "key", "keyboard"),
          mark(150, "key", "keyboard"),
        ],
        200
      )
    );
    expect(d.keyWaitMaxMs).toMatchObject({ status: "measured", value: 50, n: 2 });
  });

  it("measures press duration, event counts and scroll-only idle windows", () => {
    const m = meas(
      [
        bkt(0),
        bkt(100, { scrolls: 1, scroll: 1, travel: 1 }),
        bkt(300, { scrolls: 1, scroll: 1, travel: 1 }),
        bkt(400),
      ],
      [mark(10, "activate", "mouse"), mark(20, "cancel", "keyboard"), mark(30, "activate", "mouse")],
      500
    );
    const s = summarize(m);
    const d = details(m, { ...s, contact: { ...s.contact, durations: [20, 40] } });
    expect(d.pressMeanMs).toMatchObject({ status: "measured", unit: "ms", value: 30, n: 2 });
    expect(d.activations).toMatchObject({ status: "measured", unit: "count", value: 2 });
    expect(d.cancellations).toMatchObject({ status: "measured", unit: "count", value: 1 });
    expect(d.transitions).toMatchObject({
      status: "measured",
      unit: "count",
      value: s.sequence.transitions.length,
    });
    expect(d.transitionMs.unit).toBe("ms");
    expect(d.scrollPauseMs).toMatchObject({ status: "measured", unit: "ms", value: 100, n: 1 });
    expect(det(meas()).scrollPauseMs).toMatchObject({ status: "not_applicable", value: null });
  });
});

describe("history", () => {
  it("compares cumulative count and duration against given previous only", () => {
    const prev = [meas([], [], 800), meas([], [], 1200)];
    const cur = meas([], [], 750);
    const h = history(prev, cur);
    expect(h.previousCompleted).toBe(2);
    expect(h.completedCount).toBe(3);
    expect(h.meanDurationMs).toBe(1000);
    expect(h.durationDeltaMs).toBe(-250);
    expect(h.durationRatio).toBe(0.75);
    expect(h.durationComparison).toBe("faster");
    expect(history(prev, cur)).toEqual(h);
    expect(prev.length).toBe(2);
    expect(history(prev, meas([], [], 1000)).durationComparison).toBe("same");
    expect(history(prev, meas([], [], 1500)).durationComparison).toBe("slower");
    const empty = history([], cur);
    expect(empty.meanDurationMs).toBeNull();
    expect(empty.durationDeltaMs).toBeNull();
    expect(empty.durationComparison).toBe("unknown");
    expect(empty.completedCount).toBe(1);
  });

  it("checks method order consistency only against given previous", () => {
    const orderMarks = [mark(10, "input", "mouse"), mark(20, "key", "keyboard")];
    const prev = [meas([], orderMarks)];
    const same = history(prev, meas([], [mark(30, "input", "mouse"), mark(40, "key", "keyboard")]));
    expect(same.methodOrder).toEqual(["mouse", "keyboard"]);
    expect(same.methodOrderConsistent).toBe(true);
    const swapped = history(prev, meas([], [mark(10, "key", "keyboard"), mark(20, "input", "mouse")]));
    expect(swapped.methodOrder).toEqual(["keyboard", "mouse"]);
    expect(swapped.methodOrderConsistent).toBe(false);
    expect(history([], meas([], orderMarks)).methodOrderConsistent).toBeNull();
    expect(history(prev, meas()).methodOrderConsistent).toBeNull();
  });
});
