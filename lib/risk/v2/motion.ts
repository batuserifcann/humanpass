import type { summarize } from "@/lib/study/measurement-summary";

type Metrics = ReturnType<typeof summarize>["metrics"];

function measured(metric: { status: string; value: number | null }): number | null {
  return metric.status === "measured" ? metric.value : null;
}

export function motionFeatures(metrics: Metrics, activeMoveBuckets: number) {
  const acceleration = activeMoveBuckets < 2 ? null : measured(metrics.acceleration);

  return {
    fact: {
      status: metrics.speed.status,
      n: activeMoveBuckets,
      source: "movement" as const,
    },
    speed: measured(metrics.speed),
    turns: measured(metrics.turns),
    path: measured(metrics.path),
    acceleration,
    pauseMs:
      activeMoveBuckets >= 2 && (metrics.scrolls.value ?? 0) === 0
        ? measured(metrics.pauseMs)
        : null,
    dragMs: activeMoveBuckets === 0 ? null : measured(metrics.dragMs),
  };
}
