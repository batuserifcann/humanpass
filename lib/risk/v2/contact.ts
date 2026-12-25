import type { QualityReason, summarize } from "@/lib/study/measurement-summary";

type Metrics = ReturnType<typeof summarize>["metrics"];

export function contactFeatures(metrics: Metrics) {
  const n = metrics.pressMeanMs.n;
  const cancellations = metrics.cancellations.value;
  const status: QualityReason =
    n > 0
      ? "measured"
      : (cancellations ?? 0) > 0 || metrics.touchMeanMs.status === "insufficient"
        ? "insufficient"
        : metrics.touchMeanMs.status;
  return {
    fact: { status, n, source: "contact" },
    pressMeanMs: metrics.pressMeanMs.value,
    touchMeanMs: metrics.touchMeanMs.value,
    activations: metrics.activations.value,
    cancellations,
  };
}

export function scrollFeatures(metrics: Metrics) {
  const n = metrics.scrolls.value ?? 0;
  return {
    fact: { status: metrics.scrollSpeed.status, n, source: "scroll" },
    travel: metrics.travel.value,
    scrollSpeed: metrics.scrollSpeed.value,
    scrollTurns: n >= 2 ? metrics.scrollTurns.value : null,
    scrollPauseMs: n >= 2 ? metrics.scrollPauseMs.value : null,
  };
}
