import type { Bucket, Measurement } from "@/lib/study/measurement-contract";
import type { QualityReason, basicSummary } from "@/lib/study/measurement-summary";
import { sequenceStats } from "@/lib/study/measurement-sequence";

export type DetailStatus = "measured" | "not_applicable" | "insufficient" | "unknown";
export interface DetailMetric {
  status: DetailStatus;
  unit: string;
  n: number;
  value: number | null;
}
export type DetailBucket = Bucket & {
  dragMs?: number;
  scrollTurns?: number;
  scrollFirstMs?: number;
  scrollLastMs?: number;
};

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const mean = (xs: readonly number[]): number | null => (xs.length ? sum(xs) / xs.length : null);
const maxOf = (xs: readonly number[]): number | null =>
  xs.length ? xs.reduce((a, b) => Math.max(a, b), 0) : null;
const present = (xs: (number | undefined)[]): number[] => xs.filter((x): x is number => x !== undefined);
const q = (r: QualityReason): DetailStatus => (r === "missing" ? "unknown" : r);

function metric(
  value: number | null,
  unit: string,
  n: number,
  fallback: DetailStatus = "not_applicable"
): DetailMetric {
  if (value !== null) return { status: "measured", unit, n, value };
  return { status: fallback === "measured" ? "insufficient" : fallback, unit, n, value: null };
}

export function details(m: Measurement, s: ReturnType<typeof basicSummary>) {
  const buckets: DetailBucket[] = m.buckets;
  let keyN = 0,
    repeats = 0,
    bulk = 0,
    activations = 0,
    cancellations = 0;
  let firstActivate: number | null = null;
  for (const mk of m.marks) {
    const kind: string = mk.kind;
    if (kind === "key") keyN++;
    if (kind === "repeat") repeats++;
    if (kind === "bulk") bulk++;
    if (kind === "activate") {
      activations++;
      if (firstActivate === null) firstActivate = mk.at;
    }
    if (kind === "cancel" || kind === "cancellation") cancellations++;
  }
  const idleGaps: number[] = [];
  let activeN = 0,
    prevEnd: number | null = null;
  for (const b of m.buckets) {
    if (b.moves > 0 || b.scrolls > 0) {
      if (prevEnd !== null) idleGaps.push(Math.max(0, b.at - prevEnd));
      prevEnd = b.at + b.ms;
      activeN++;
    }
  }
  const scrollIdle: number[] = [];
  let prevScrollEnd: number | null = null;
  for (const b of m.buckets) {
    if (b.scrolls > 0) {
      if (prevScrollEnd !== null) scrollIdle.push(Math.max(0, b.at - prevScrollEnd));
      prevScrollEnd = b.at + b.ms;
    }
  }
  const dragVals = present(buckets.map((b) => b.dragMs));
  const turnVals = present(buckets.map((b) => b.scrollTurns));
  let firstScroll: number | null = null,
    lastScroll: number | null = null,
    spanN = 0;
  for (const b of buckets) {
    const f = b.scrollFirstMs,
      l = b.scrollLastMs;
    if (f !== undefined) firstScroll = firstScroll === null ? f : Math.min(firstScroll, f);
    if (l !== undefined) lastScroll = lastScroll === null ? l : Math.max(lastScroll, l);
    if (f !== undefined && l !== undefined) spanN++;
  }
  const scrollElapsed =
    firstScroll !== null && lastScroll !== null && spanN > 0 ? Math.max(0, lastScroll - firstScroll) : null;
  const hasActivity = m.marks.length > 0 || m.buckets.length > 0;
  const keyFallback: DetailStatus =
    s.quality.keyboard === "unknown" ? "unknown" : keyN > 0 ? "insufficient" : "not_applicable";
  const noDrag: DetailStatus = s.drag > 0 ? "insufficient" : "not_applicable";
  const noScroll: DetailStatus = s.scrolls > 0 ? "insufficient" : "not_applicable";
  const noGap: DetailStatus = activeN > 0 ? "insufficient" : "not_applicable";
  const noAct: DetailStatus = m.marks.length > 0 ? "insufficient" : "not_applicable";
  return {
    durationMs: metric(s.durationMs, "ms", 1),
    path: metric(s.moves > 0 ? s.path : null, "diagonals", m.buckets.length, q(s.quality.motion)),
    turns: metric(s.moves > 0 ? s.turns : null, "count", m.buckets.length, q(s.quality.motion)),
    drag: metric(s.moves > 0 ? s.drag : null, "diagonals", m.buckets.length, q(s.quality.motion)),
    travel: metric(s.scrolls > 0 ? s.travel : null, "vh", m.buckets.length, q(s.quality.scroll)),
    scroll: metric(s.scrolls > 0 ? s.scroll : null, "vh", m.buckets.length, q(s.quality.scroll)),
    moves: metric(m.buckets.length ? s.moves : null, "count", m.buckets.length),
    scrolls: metric(m.buckets.length ? s.scrolls : null, "count", m.buckets.length),
    speed: metric(s.speed, "diagonals/s", s.moves, q(s.quality.motion)),
    scrollSpeed: metric(s.scrollSpeed, "vh/s", s.scrolls, q(s.quality.scroll)),
    acceleration: metric(
      mean(s.accelerations),
      "diagonals/s^2",
      s.accelerations.length,
      q(s.quality.acceleration)
    ),
    transitionMs: metric(mean(s.sequence.transitions), "ms", s.sequence.transitions.length),
    reactionMs: metric(
      s.sequence.reactionMs,
      "ms",
      s.sequence.reactionMs === null ? 0 : 1,
      q(s.quality.reaction)
    ),
    hiddenMs: metric(s.sequence.hiddenMs, "ms", 1),
    blurMs: metric(s.sequence.blurMs, "ms", 1),
    keyMeanMs: metric(s.keys.meanMs ?? null, "ms", keyN, q(s.quality.keyboard)),
    pressMeanMs: metric(mean(s.contact.durations), "ms", s.contact.durations.length),
    touchMeanMs: metric(mean(s.contact.touchMs), "ms", s.contact.touchMs.length, q(s.quality.touch)),
    pauseMs: metric(activeN > 0 ? sum(idleGaps) : null, "ms", idleGaps.length),
    scrollPauseMs: metric(s.scrolls > 0 ? sum(scrollIdle) : null, "ms", scrollIdle.length, noScroll),
    idleGapMaxMs: metric(idleGaps.length ? maxOf(idleGaps) : null, "ms", idleGaps.length, noGap),
    dragMs: metric(dragVals.length ? sum(dragVals) : null, "ms", dragVals.length, noDrag),
    scrollTurns: metric(turnVals.length ? sum(turnVals) : null, "count", turnVals.length, noScroll),
    scrollElapsedMs: metric(scrollElapsed, "ms", spanN, noScroll),
    keyWaitMaxMs: metric(maxOf(s.keys.intervals), "ms", s.keys.intervals.length, keyFallback),
    repeats: metric(hasActivity ? repeats : null, "count", repeats),
    bulk: metric(hasActivity ? bulk : null, "count", bulk),
    activations: metric(hasActivity ? activations : null, "count", activations),
    cancellations: metric(hasActivity ? cancellations : null, "count", cancellations),
    transitions: metric(
      hasActivity ? s.sequence.transitions.length : null,
      "count",
      s.sequence.transitions.length
    ),
    firstActivateMs: metric(firstActivate, "ms", firstActivate === null ? 0 : 1, noAct),
  };
}

const sameOrder = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export function history(previous: Measurement[], current: Measurement) {
  const meanDurationMs = mean(previous.map((p) => p.durationMs));
  const durationDeltaMs = meanDurationMs === null ? null : current.durationMs - meanDurationMs;
  const durationRatio =
    meanDurationMs !== null && meanDurationMs > 0 ? current.durationMs / meanDurationMs : null;
  const durationComparison: "unknown" | "faster" | "slower" | "same" =
    durationDeltaMs === null
      ? "unknown"
      : durationDeltaMs < 0
        ? "faster"
        : durationDeltaMs > 0
          ? "slower"
          : "same";
  const methodOrder = sequenceStats(current.marks, current.durationMs).methods;
  const prevOrders = previous
    .map((p) => sequenceStats(p.marks, p.durationMs).methods)
    .filter((o) => o.length > 0);
  const methodOrderConsistent =
    methodOrder.length === 0 || prevOrders.length === 0
      ? null
      : prevOrders.every((o) => sameOrder(o, methodOrder));
  return {
    previousCompleted: previous.length,
    completedCount: previous.length + 1,
    meanDurationMs,
    durationDeltaMs,
    durationRatio,
    durationComparison,
    methodOrder,
    methodOrderConsistent,
  };
}
