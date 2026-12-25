import type { QualityReason, summarize } from "@/lib/study/measurement-summary";

export function keyboardFeatures(
  metrics: ReturnType<typeof summarize>["metrics"],
  keyIntervals: number
) {
  const status: QualityReason = metrics.keyMeanMs.status;
  return {
    fact: { status, n: keyIntervals, source: "keyboard" },
    keyMeanMs: metrics.keyMeanMs.value,
    keyWaitMaxMs: metrics.keyWaitMaxMs.value,
    bulk: metrics.bulk.value,
    repeats: metrics.repeats.value,
  };
}

export function timingFeatures(
  metrics: ReturnType<typeof summarize>["metrics"],
  visibleMs: number
) {
  const status: QualityReason =
    visibleMs === 0 ? "insufficient" : metrics.reactionMs.status;
  return {
    fact: { status, n: status === "measured" ? 1 : 0, source: "timing" },
    reactionMs: metrics.reactionMs.value,
    durationMs: metrics.durationMs.value,
    visibleMs,
  };
}
